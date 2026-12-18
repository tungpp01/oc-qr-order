-- Hardening and round-two APIs.
alter table public.tables add constraint tables_token_has_16_random_characters
  check (length(replace(token::text, '-', '')) >= 16);

alter table public.orders add column total_amount integer not null default 0 check (total_amount >= 0);
alter table public.order_items
  add column unit_price integer not null default 0 check (unit_price >= 0),
  add column options_price integer not null default 0 check (options_price >= 0),
  add column line_total integer not null default 0 check (line_total >= 0);

create type public.table_request_type as enum ('call_staff', 'request_payment');
create type public.table_request_status as enum ('open', 'done');
create table public.table_requests (
  id uuid primary key default gen_random_uuid(),
  table_id uuid not null references public.tables(id) on delete restrict,
  type public.table_request_type not null,
  status public.table_request_status not null default 'open',
  created_at timestamptz not null default now(),
  completed_at timestamptz
);
create index table_requests_open_idx on public.table_requests (status, created_at asc);

create function public.token_owns_request(target_request_id uuid) returns boolean
language sql stable security definer set search_path = public
as $$
  select exists (
    select 1 from public.table_requests r
    join public.tables t on t.id = r.table_id
    where r.id = target_request_id and t.token = public.current_table_token()
  )
$$;

create function public.set_request_completed_at() returns trigger language plpgsql as $$
begin
  if new.status = 'done' and old.status <> 'done' then new.completed_at = now(); end if;
  if new.status = 'open' then new.completed_at = null; end if;
  return new;
end;
$$;
create trigger table_requests_completed_at before update of status on public.table_requests
for each row execute function public.set_request_completed_at();

-- Inserted prices are always read from menu_items/item_options, never from client JSON.
create or replace function public.create_order(p_items jsonb) returns public.orders
language plpgsql security invoker set search_path = public
as $$
declare
  created_order public.orders;
  item jsonb;
  current_table_id uuid;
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
  select id into current_table_id from public.tables where token = public.current_table_token();
  if current_table_id is null then raise exception 'invalid table token' using errcode = '22023'; end if;

  -- Serializes a table's orders so the rate check cannot be raced.
  perform pg_advisory_xact_lock(hashtext(current_table_id::text));
  if (select count(*) from public.orders where table_id = current_table_id and created_at >= now() - interval '1 minute') >= 5 then
    raise exception 'order rate limit exceeded' using errcode = 'P0001';
  end if;

  insert into public.orders (table_id) values (current_table_id) returning * into created_order;
  for item in select value from jsonb_array_elements(p_items) loop
    selected_item := (item ->> 'menuItemId')::uuid;
    selected_quantity := (item ->> 'quantity')::integer;
    option_ids := coalesce(item -> 'selectedOptionIds', '[]'::jsonb);
    if selected_quantity is null or selected_quantity < 1 then raise exception 'quantity must be positive' using errcode = '22023'; end if;
    if jsonb_typeof(option_ids) <> 'array' then raise exception 'selectedOptionIds must be an array' using errcode = '22023'; end if;

    select price into base_price from public.menu_items where id = selected_item and is_available;
    if base_price is null then raise exception 'menu item is unavailable or does not exist' using errcode = '22023'; end if;
    select count(*), coalesce(sum(price_delta), 0), coalesce(jsonb_agg(jsonb_build_object('id', id, 'name', name, 'optionGroup', option_group, 'priceDelta', price_delta)), '[]'::jsonb)
      into option_count, extra_price, options_snapshot
    from public.item_options
    where menu_item_id = selected_item and id in (select jsonb_array_elements_text(option_ids)::uuid);
    if option_count <> jsonb_array_length(option_ids) then raise exception 'invalid option for menu item' using errcode = '22023'; end if;

    insert into public.order_items (order_id, menu_item_id, quantity, selected_options, note, unit_price, options_price, line_total)
    values (created_order.id, selected_item, selected_quantity, options_snapshot, coalesce(item ->> 'note', ''), base_price, extra_price, (base_price + extra_price) * selected_quantity);
    running_total := running_total + (base_price + extra_price) * selected_quantity;
  end loop;
  update public.orders set total_amount = running_total where id = created_order.id returning * into created_order;
  return created_order;
end;
$$;

create function public.rotate_table_token(target_table_id uuid) returns public.tables
language plpgsql security invoker set search_path = public
as $$
declare changed public.tables;
begin
  update public.tables set token = gen_random_uuid() where id = target_table_id returning * into changed;
  if changed.id is null then raise exception 'table not found' using errcode = 'P0002'; end if;
  return changed;
end;
$$;

alter table public.table_requests enable row level security;
create policy "guest creates own table requests" on public.table_requests for insert with check (public.token_owns_table(table_id));
create policy "guest reads own table requests" on public.table_requests for select using (public.token_owns_table(table_id));
create policy "admin manages table requests" on public.table_requests for all to authenticated using (public.is_admin()) with check (public.is_admin());
create policy "admin manages tables" on public.tables for all to authenticated using (public.is_admin()) with check (public.is_admin());

grant select, insert on public.table_requests to anon, authenticated;
grant update on public.table_requests to authenticated;
grant insert, update, delete on public.tables to authenticated;
grant execute on function public.create_order(jsonb), public.rotate_table_token(uuid) to anon, authenticated;

alter publication supabase_realtime add table public.orders, public.table_requests;
