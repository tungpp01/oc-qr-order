-- Revert weight-based menu items: restore fixed-price portion-only schema, RPCs, trigger, and seeded dish prices.

drop policy if exists "admin updates order items" on public.order_items;
revoke update on public.order_items from authenticated;

drop function if exists public.set_order_item_actual_weight(uuid, integer);
drop function if exists public.calc_weight_line_total(integer, integer, integer);

-- Restore enforce_order_transition without weight check (keep cancel_reason check).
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

-- Restore create_order for fixed-price portion items (keep ordering_enabled, table_sessions, idempotency_key, rate limit).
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

grant execute on function public.create_order(jsonb, integer, uuid) to anon, authenticated, service_role;

-- Drop weight-based columns from order_items and menu_items.
alter table public.order_items
  drop column if exists ordered_weight_g,
  drop column if exists actual_weight_g,
  drop column if exists is_estimated;

alter table public.menu_items
  drop constraint if exists menu_items_weight_price_check,
  drop column if exists sale_unit,
  drop column if exists price_per_kg,
  drop column if exists min_weight_g,
  drop column if exists step_g;

-- Restore original fixed portion prices for the 9 seeded dishes.
update public.menu_items set price = 120000 where id = '40000000-0000-0000-0000-000000000001';
update public.menu_items set price = 120000 where id = '40000000-0000-0000-0000-000000000002';
update public.menu_items set price = 110000 where id = '40000000-0000-0000-0000-000000000003';
update public.menu_items set price = 85000  where id = '40000000-0000-0000-0000-000000000004';
update public.menu_items set price = 85000  where id = '40000000-0000-0000-0000-000000000005';
update public.menu_items set price = 90000  where id = '40000000-0000-0000-0000-000000000006';
update public.menu_items set price = 95000  where id = '40000000-0000-0000-0000-000000000008';
update public.menu_items set price = 180000 where id = '40000000-0000-0000-0000-000000000010';
update public.menu_items set price = 160000 where id = '40000000-0000-0000-0000-000000000011';
