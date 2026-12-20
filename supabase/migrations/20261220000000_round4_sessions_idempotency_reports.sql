-- Round 4: table sessions, order idempotency, cancel reasons, global ordering toggle, and session-scoped RLS.

create table public.table_sessions (
  id uuid primary key default gen_random_uuid(),
  table_id uuid not null references public.tables(id) on delete restrict,
  opened_at timestamptz not null default now(),
  closed_at timestamptz,
  close_reason text not null default ''
);

create unique index table_sessions_one_open_per_table_idx
  on public.table_sessions (table_id)
  where closed_at is null;

create index table_sessions_table_opened_idx
  on public.table_sessions (table_id, opened_at desc);

alter table public.orders
  add column session_id uuid references public.table_sessions(id) on delete restrict,
  add column idempotency_key uuid,
  add column cancel_reason text not null default '';

create unique index orders_session_idempotency_idx
  on public.orders (session_id, idempotency_key)
  where idempotency_key is not null;

create index orders_session_created_idx
  on public.orders (session_id, created_at desc);

create table public.settings (
  id integer primary key default 1 check (id = 1),
  ordering_enabled boolean not null default true,
  updated_at timestamptz not null default now()
);

insert into public.settings (id, ordering_enabled)
values (1, true)
on conflict (id) do nothing;

-- Session-scoped ownership helpers for guest RLS (prevents reading previous closed sessions or other tables).
create function public.token_owns_active_session(target_session_id uuid) returns boolean
language sql stable security definer set search_path = public
as $$
  select exists (
    select 1
    from public.table_sessions s
    join public.tables t on t.id = s.table_id
    where s.id = target_session_id
      and s.closed_at is null
      and t.token = public.current_table_token()
  )
$$;

create function public.token_owns_active_order(target_order_id uuid) returns boolean
language sql stable security definer set search_path = public
as $$
  select exists (
    select 1
    from public.orders o
    join public.table_sessions s on s.id = o.session_id
    join public.tables t on t.id = o.table_id
    where o.id = target_order_id
      and s.closed_at is null
      and t.token = public.current_table_token()
  )
$$;

-- Enforce cancel_reason whenever an order transitions to cancelled.
create or replace function public.enforce_order_transition() returns trigger
language plpgsql as $$
begin
  if new.status = old.status then return new; end if;
  if (old.status = 'new' and new.status in ('preparing', 'cancelled'))
     or (old.status = 'preparing' and new.status in ('served', 'cancelled'))
     or (old.status = 'served' and new.status = 'paid') then
    if new.status = 'cancelled' and btrim(coalesce(new.cancel_reason, '')) = '' then
      raise exception 'cancel_reason is required when cancelling an order'
        using errcode = '22023';
    end if;
    return new;
  end if;
  raise exception 'invalid order status transition: % -> %', old.status, new.status
    using errcode = '22023';
end;
$$;

-- Update create_order to enforce settings.ordering_enabled, active table session, and Idempotency-Key.
drop function if exists public.create_order(jsonb, integer);
drop function if exists public.create_order(jsonb);

create function public.create_order(
  p_items jsonb,
  p_rate_limit integer default 10,
  p_idempotency_key uuid default null
) returns public.orders
language plpgsql security invoker set search_path = public
as $$
declare
  created_order public.orders;
  existing_order public.orders;
  item jsonb;
  current_table_id uuid;
  current_session_id uuid;
  is_ordering_open boolean;
  selected_item uuid;
  selected_quantity integer;
  option_ids jsonb;
  base_price integer;
  extra_price integer;
  option_count integer;
  options_snapshot jsonb;
  running_total integer := 0;
begin
  if jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) = 0 then
    raise exception 'items must be a non-empty array' using errcode = '22023';
  end if;
  if p_rate_limit is null or p_rate_limit < 1 or p_rate_limit > 1000 then
    raise exception 'rate limit must be between 1 and 1000' using errcode = '22023';
  end if;

  select ordering_enabled into is_ordering_open from public.settings where id = 1;
  if coalesce(is_ordering_open, true) = false then
    raise exception 'ordering is temporarily disabled' using errcode = 'P0001';
  end if;

  select id into current_table_id from public.tables where token = public.current_table_token();
  if current_table_id is null then
    raise exception 'invalid table token' using errcode = '22023';
  end if;

  -- Serialize per table to prevent race conditions on idempotency and rate limit.
  perform pg_advisory_xact_lock(hashtext(current_table_id::text));

  select id into current_session_id
  from public.table_sessions
  where table_id = current_table_id and closed_at is null
  limit 1;

  if current_session_id is null then
    raise exception 'table session is not open' using errcode = 'P0001';
  end if;

  if p_idempotency_key is not null then
    select * into existing_order
    from public.orders
    where session_id = current_session_id and idempotency_key = p_idempotency_key
    limit 1;
    if existing_order.id is not null then
      return existing_order;
    end if;
  end if;

  if (select count(*) from public.orders where table_id = current_table_id and created_at >= now() - interval '1 minute') >= p_rate_limit then
    raise exception 'order rate limit exceeded' using errcode = 'P0001';
  end if;

  insert into public.orders (table_id, session_id, idempotency_key)
  values (current_table_id, current_session_id, p_idempotency_key)
  returning * into created_order;

  for item in select value from jsonb_array_elements(p_items) loop
    selected_item := (item ->> 'menuItemId')::uuid;
    selected_quantity := (item ->> 'quantity')::integer;
    option_ids := coalesce(item -> 'selectedOptionIds', '[]'::jsonb);
    if selected_quantity is null or selected_quantity < 1 then
      raise exception 'quantity must be positive' using errcode = '22023';
    end if;
    if jsonb_typeof(option_ids) <> 'array' then
      raise exception 'selectedOptionIds must be an array' using errcode = '22023';
    end if;

    select price into base_price from public.menu_items where id = selected_item and is_available;
    if base_price is null then
      raise exception 'menu item is unavailable or does not exist' using errcode = '22023';
    end if;

    select count(*), coalesce(sum(price_delta), 0), coalesce(jsonb_agg(jsonb_build_object('id', id, 'name', name, 'optionGroup', option_group, 'priceDelta', price_delta)), '[]'::jsonb)
      into option_count, extra_price, options_snapshot
    from public.item_options
    where menu_item_id = selected_item and id in (select jsonb_array_elements_text(option_ids)::uuid);
    if option_count <> jsonb_array_length(option_ids) then
      raise exception 'invalid option for menu item' using errcode = '22023';
    end if;

    insert into public.order_items (order_id, menu_item_id, quantity, selected_options, note, unit_price, options_price, line_total)
    values (
      created_order.id,
      selected_item,
      selected_quantity,
      options_snapshot,
      coalesce(item ->> 'note', ''),
      base_price,
      extra_price,
      (base_price + extra_price) * selected_quantity
    );
    running_total := running_total + (base_price + extra_price) * selected_quantity;
  end loop;

  update public.orders set total_amount = running_total where id = created_order.id returning * into created_order;
  return created_order;
end;
$$;

-- Open or return existing open session for a table (admin only via route).
create function public.open_table_session(p_table_id uuid) returns public.table_sessions
language plpgsql security invoker set search_path = public
as $$
declare
  active_session public.table_sessions;
begin
  if not exists (select 1 from public.tables where id = p_table_id) then
    raise exception 'table not found' using errcode = 'P0002';
  end if;

  select * into active_session
  from public.table_sessions
  where table_id = p_table_id and closed_at is null
  limit 1;

  if active_session.id is not null then
    return active_session;
  end if;

  insert into public.table_sessions (table_id)
  values (p_table_id)
  returning * into active_session;
  return active_session;
end;
$$;

-- Close active session if all orders are paid/cancelled, or force close with reason.
create function public.close_table_session(
  p_table_id uuid,
  p_force boolean default false,
  p_reason text default ''
) returns public.table_sessions
language plpgsql security invoker set search_path = public
as $$
declare
  active_session public.table_sessions;
  unfinished_count integer;
begin
  select * into active_session
  from public.table_sessions
  where table_id = p_table_id and closed_at is null
  limit 1;

  if active_session.id is null then
    raise exception 'no open session for table' using errcode = 'P0002';
  end if;

  select count(*) into unfinished_count
  from public.orders
  where session_id = active_session.id
    and status not in ('paid', 'cancelled');

  if unfinished_count > 0 then
    if not coalesce(p_force, false) then
      raise exception 'cannot close table with open orders' using errcode = 'P0001';
    end if;
    if btrim(coalesce(p_reason, '')) = '' then
      raise exception 'force close requires a reason' using errcode = '22023';
    end if;
  end if;

  update public.table_sessions
  set closed_at = now(),
      close_reason = btrim(coalesce(p_reason, ''))
  where id = active_session.id
  returning * into active_session;

  return active_session;
end;
$$;

-- Guest self-cancel for own 'new' order in active session.
create function public.cancel_guest_order(p_order_id uuid) returns public.orders
language plpgsql security definer set search_path = public
as $$
declare
  target_order public.orders;
begin
  select o.* into target_order
  from public.orders o
  join public.table_sessions s on s.id = o.session_id
  join public.tables t on t.id = o.table_id
  where o.id = p_order_id
    and s.closed_at is null
    and t.token = public.current_table_token()
  limit 1;

  if target_order.id is null then
    raise exception 'order not found in active table session' using errcode = 'P0002';
  end if;

  if target_order.status <> 'new' then
    raise exception 'only new orders can be cancelled by guest' using errcode = '22023';
  end if;

  update public.orders
  set status = 'cancelled',
      cancel_reason = 'Khách tự hủy'
  where id = target_order.id
  returning * into target_order;

  return target_order;
end;
$$;

-- RLS policies for table_sessions, settings, and session-isolated guest orders/items.
alter table public.table_sessions enable row level security;
alter table public.settings enable row level security;

create policy "guest reads own open session" on public.table_sessions
  for select using (closed_at is null and public.token_owns_table(table_id));

create policy "admin manages table sessions" on public.table_sessions
  for all to authenticated using (public.is_admin()) with check (public.is_admin());

create policy "public reads settings" on public.settings
  for select using (true);

create policy "admin manages settings" on public.settings
  for all to authenticated using (public.is_admin()) with check (public.is_admin());

drop policy if exists "guest reads own orders" on public.orders;
create policy "guest reads own orders" on public.orders
  for select using (public.token_owns_active_session(session_id));

drop policy if exists "guest reads own order items" on public.order_items;
create policy "guest reads own order items" on public.order_items
  for select using (public.token_owns_active_order(order_id));

-- Grants
grant select on public.table_sessions, public.settings to anon, authenticated;
grant insert, update, delete on public.table_sessions, public.settings to authenticated;
grant all privileges on public.table_sessions, public.settings to service_role;

revoke all on function public.create_order(jsonb, integer, uuid) from public, anon, authenticated;
grant execute on function public.create_order(jsonb, integer, uuid) to service_role;
grant execute on function public.open_table_session(uuid) to authenticated, service_role;
grant execute on function public.close_table_session(uuid, boolean, text) to authenticated, service_role;
revoke all on function public.cancel_guest_order(uuid) from public, anon, authenticated;
grant execute on function public.cancel_guest_order(uuid) to service_role;

alter publication supabase_realtime add table public.table_sessions, public.settings;
