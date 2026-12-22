-- Round 6: Lazy auto-open table sessions (pending | active | closed),
-- pending item/order limits, auto-activate on preparing, session reject, and lazy idle expiration.

alter table public.settings
  add column if not exists auto_open_enabled boolean not null default true,
  add column if not exists pending_max_items integer not null default 20
    check (pending_max_items >= 1 and pending_max_items <= 500),
  add column if not exists session_idle_hours integer not null default 4
    check (session_idle_hours >= 1 and session_idle_hours <= 72);

alter table public.table_sessions
  add column if not exists status text not null default 'active'
    check (status in ('pending', 'active', 'closed')),
  add column if not exists last_activity_at timestamptz not null default now();

update public.table_sessions
set status = case when closed_at is not null then 'closed' else 'active' end,
    last_activity_at = coalesce(closed_at, opened_at);

-- Manual admin open creates an active session (or promotes a pending session to active).
create or replace function public.open_table_session(p_table_id uuid) returns public.table_sessions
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
    if active_session.status = 'pending' then
      update public.table_sessions
      set status = 'active', last_activity_at = now()
      where id = active_session.id
      returning * into active_session;
    end if;
    return active_session;
  end if;

  insert into public.table_sessions (table_id, status, last_activity_at)
  values (p_table_id, 'active', now())
  returning * into active_session;
  return active_session;
end;
$$;

-- Manual admin close marks status = 'closed'.
create or replace function public.close_table_session(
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
    if not coalesce(p_force, false) or btrim(coalesce(p_reason, '')) = '' then
      raise exception 'cannot close table with open orders (pass force=true and reason)'
        using errcode = 'P0001';
    end if;
  end if;

  update public.table_sessions
  set closed_at = now(),
      status = 'closed',
      close_reason = coalesce(nullif(btrim(p_reason), ''), ''),
      last_activity_at = now()
  where id = active_session.id
  returning * into active_session;

  return active_session;
end;
$$;

-- Update pay_bill so closing the session also sets status = 'closed'.
create or replace function public.pay_bill(
  p_bill_id uuid,
  p_method text
) returns public.bills
language plpgsql security invoker set search_path = public
as $$
declare
  v_bill public.bills;
begin
  if p_method is null or p_method not in ('cash', 'transfer') then
    raise exception 'method must be cash or transfer' using errcode = '22023';
  end if;

  select * into v_bill
  from public.bills
  where id = p_bill_id
  for update;

  if v_bill.id is null then
    raise exception 'bill not found' using errcode = 'P0002';
  end if;
  if v_bill.status <> 'open' then
    raise exception 'only open bills can be paid' using errcode = 'P0001';
  end if;

  update public.bills
  set status = 'paid',
      paid_method = p_method,
      paid_at = now()
  where id = p_bill_id
  returning * into v_bill;

  perform set_config('app.paying_bill', 'true', true);
  update public.orders
  set status = 'paid'
  where session_id = v_bill.session_id
    and status in ('new', 'preparing', 'served');

  update public.table_sessions
  set closed_at = now(),
      status = 'closed',
      last_activity_at = now()
  where id = v_bill.session_id
    and closed_at is null;

  return v_bill;
end;
$$;

-- Reject a session (mandatory reason): cancel active orders in that session, void open bill, close session.
create or replace function public.reject_table_session(
  p_session_id uuid,
  p_reason text
) returns public.table_sessions
language plpgsql security invoker set search_path = public
as $$
declare
  sess public.table_sessions;
  clean_reason text := left(btrim(coalesce(p_reason, '')), 200);
begin
  if clean_reason = '' then
    raise exception 'reason is required when rejecting a session' using errcode = '22023';
  end if;

  select * into sess
  from public.table_sessions
  where id = p_session_id
  for update;

  if sess.id is null then
    raise exception 'table session not found' using errcode = 'P0002';
  end if;
  if sess.closed_at is not null then
    raise exception 'table session is already closed' using errcode = 'P0001';
  end if;

  update public.orders
  set status = 'cancelled',
      cancel_reason = clean_reason
  where session_id = p_session_id
    and status in ('new', 'preparing');

  update public.bills
  set status = 'void',
      void_reason = clean_reason,
      voided_at = now()
  where session_id = p_session_id
    and status = 'open';

  update public.table_sessions
  set status = 'closed',
      closed_at = now(),
      close_reason = clean_reason,
      last_activity_at = now()
  where id = p_session_id
  returning * into sess;

  return sess;
end;
$$;

-- Transitioning an order from new -> preparing atomically activates a pending session in the same transaction.
create or replace function public.enforce_order_transition() returns trigger
language plpgsql as $$
begin
  if new.status = old.status then return new; end if;
  if current_setting('app.paying_bill', true) = 'true'
     and old.status in ('new', 'preparing', 'served')
     and new.status = 'paid' then
    return new;
  end if;
  if (old.status = 'new' and new.status in ('preparing', 'cancelled'))
     or (old.status = 'preparing' and new.status in ('served', 'cancelled'))
     or (old.status = 'served' and new.status = 'paid') then
    if new.status = 'cancelled' and btrim(coalesce(new.cancel_reason, '')) = '' then
      raise exception 'cancel_reason is required when cancelling an order'
        using errcode = '22023';
    end if;
    if new.session_id is not null then
      if old.status = 'new' and new.status = 'preparing' then
        update public.table_sessions
        set status = 'active', last_activity_at = now()
        where id = new.session_id and status = 'pending' and closed_at is null;
      end if;
      update public.table_sessions
      set last_activity_at = now()
      where id = new.session_id and closed_at is null;
    end if;
    return new;
  end if;
  raise exception 'invalid order status transition: % -> %', old.status, new.status
    using errcode = '22023';
end;
$$;

-- Update create_order with lazy auto-open (pending), pending order/item limits, and lazy idle expiration.
drop function if exists public.create_order(jsonb, integer, uuid);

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
  current_sess public.table_sessions;
  v_ordering_enabled boolean := true;
  v_auto_open_enabled boolean := true;
  v_pending_max_items integer := 20;
  v_idle_hours integer := 4;
  total_requested_qty integer := 0;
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

  select
    coalesce(ordering_enabled, true),
    coalesce(auto_open_enabled, true),
    coalesce(pending_max_items, 20),
    coalesce(session_idle_hours, 4)
  into v_ordering_enabled, v_auto_open_enabled, v_pending_max_items, v_idle_hours
  from public.settings
  where id = 1;

  if v_ordering_enabled = false then
    raise exception 'ordering is temporarily disabled' using errcode = 'P0001';
  end if;

  select id into current_table_id from public.tables where token = public.current_table_token();
  if current_table_id is null then
    raise exception 'invalid table token' using errcode = '22023';
  end if;

  -- Serialize per table so concurrent guests cannot race to create duplicate sessions.
  perform pg_advisory_xact_lock(hashtext(current_table_id::text));

  select * into current_sess
  from public.table_sessions
  where table_id = current_table_id and closed_at is null
  limit 1;

  -- Lazy idle expiration for active sessions with no unfinished orders and no open bill.
  if current_sess.id is not null and current_sess.status = 'active' then
    if coalesce(current_sess.last_activity_at, current_sess.opened_at) < now() - make_interval(hours => v_idle_hours)
       and not exists (
         select 1 from public.orders
         where session_id = current_sess.id and status in ('new', 'preparing', 'served')
       )
       and not exists (
         select 1 from public.bills
         where session_id = current_sess.id and status = 'open'
       ) then
      update public.table_sessions
      set status = 'closed',
          closed_at = now(),
          close_reason = 'auto_expired_idle'
      where id = current_sess.id;
      current_sess := null;
    end if;
  end if;

  -- Pre-validate total item quantity for pending session limits.
  for item in select value from jsonb_array_elements(p_items) loop
    selected_quantity := (item ->> 'quantity')::integer;
    if selected_quantity is null or selected_quantity < 1 then
      raise exception 'quantity must be positive' using errcode = '22023';
    end if;
    total_requested_qty := total_requested_qty + selected_quantity;
  end loop;

  if current_sess.id is null then
    if v_auto_open_enabled = false then
      raise exception 'table session is not open' using errcode = 'P0001';
    end if;
    if total_requested_qty > v_pending_max_items then
      raise exception 'pending session allows at most % items', v_pending_max_items using errcode = '22023';
    end if;
    insert into public.table_sessions (table_id, status, last_activity_at)
    values (current_table_id, 'pending', now())
    returning * into current_sess;
  else
    -- Idempotency check before pending/bill checks so retries return the original order.
    if p_idempotency_key is not null then
      select * into existing_order
      from public.orders
      where session_id = current_sess.id and idempotency_key = p_idempotency_key
      limit 1;
      if existing_order.id is not null then
        return existing_order;
      end if;
    end if;

    if current_sess.status = 'pending' then
      if exists (
        select 1 from public.orders
        where session_id = current_sess.id and status <> 'cancelled'
      ) then
        raise exception 'table session is pending staff confirmation' using errcode = 'P0001';
      end if;
      if total_requested_qty > v_pending_max_items then
        raise exception 'pending session allows at most % items', v_pending_max_items using errcode = '22023';
      end if;
    end if;
  end if;

  if exists (
    select 1 from public.bills
    where session_id = current_sess.id and status in ('open', 'paid')
  ) then
    raise exception 'bill already finalized for this table session' using errcode = 'P0001';
  end if;

  if (select count(*) from public.orders where table_id = current_table_id and created_at >= now() - interval '1 minute') >= p_rate_limit then
    raise exception 'order rate limit exceeded' using errcode = 'P0001';
  end if;

  insert into public.orders (table_id, session_id, idempotency_key)
  values (current_table_id, current_sess.id, p_idempotency_key)
  returning * into created_order;

  for item in select value from jsonb_array_elements(p_items) loop
    selected_item := (item ->> 'menuItemId')::uuid;
    selected_quantity := (item ->> 'quantity')::integer;
    option_ids := coalesce(item -> 'selectedOptionIds', '[]'::jsonb);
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
  update public.table_sessions set last_activity_at = now() where id = current_sess.id;
  return created_order;
end;
$$;

grant execute on function public.create_order(jsonb, integer, uuid) to anon, authenticated, service_role;
grant execute on function public.reject_table_session(uuid, text) to authenticated, service_role;
revoke execute on function public.reject_table_session(uuid, text) from anon, public;

do $$ begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'table_sessions'
  ) then
    alter publication supabase_realtime add table public.table_sessions;
  end if;
end $$;
