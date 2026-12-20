-- Round 4 (Part 2): Weight-based menu items (gram integer storage), actual weighing,
-- 1,000 VND rounding, blocking paid until weighed, and seed updates.

alter table public.menu_items
  add column sale_unit text not null default 'portion'
    check (sale_unit in ('portion', 'weight')),
  add column price_per_kg integer
    check (price_per_kg is null or price_per_kg >= 0),
  add column min_weight_g integer not null default 100
    check (min_weight_g > 0),
  add column step_g integer not null default 100
    check (step_g > 0);

alter table public.menu_items
  add constraint menu_items_weight_price_check
    check (sale_unit <> 'weight' or (price_per_kg is not null and price_per_kg >= 0));

alter table public.order_items
  add column ordered_weight_g integer
    check (ordered_weight_g is null or ordered_weight_g > 0),
  add column actual_weight_g integer
    check (actual_weight_g is null or actual_weight_g > 0),
  add column is_estimated boolean not null default false;

-- Line total for weight-based items:
-- price_per_kg * weight_g / 1000 rounded to nearest 1,000 VND, plus fixed options_price.
create or replace function public.calc_weight_line_total(
  p_price_per_kg integer,
  p_weight_g integer,
  p_options_price integer default 0
) returns integer
language sql immutable
as $$
  select ((round((p_price_per_kg::numeric * p_weight_g::numeric) / 1000000.0))::integer * 1000)
         + coalesce(p_options_price, 0)
$$;

-- Enforce transitions: require cancel_reason on cancel, and block paid if any weight item is unweighed.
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
    if new.status = 'paid' and exists (
      select 1
      from public.order_items oi
      where oi.order_id = new.id
        and oi.ordered_weight_g is not null
        and oi.actual_weight_g is null
    ) then
      raise exception 'cannot mark order as paid while weight items are not weighed'
        using errcode = 'P0001';
    end if;
    return new;
  end if;
  raise exception 'invalid order status transition: % -> %', old.status, new.status
    using errcode = '22023';
end;
$$;

-- Update create_order to support both portion (quantity) and weight (weight_g) items.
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
  selected_weight_g integer;
  option_ids jsonb;
  menu_rec record;
  extra_price integer;
  option_count integer;
  options_snapshot jsonb;
  computed_line_total integer;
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
    option_ids := coalesce(item -> 'selectedOptionIds', '[]'::jsonb);
    if jsonb_typeof(option_ids) <> 'array' then
      raise exception 'selectedOptionIds must be an array' using errcode = '22023';
    end if;

    select id, price, sale_unit, price_per_kg, min_weight_g, step_g
      into menu_rec
    from public.menu_items
    where id = selected_item and is_available;

    if menu_rec.id is null then
      raise exception 'menu item is unavailable or does not exist' using errcode = '22023';
    end if;

    select count(*), coalesce(sum(price_delta), 0), coalesce(jsonb_agg(jsonb_build_object('id', id, 'name', name, 'optionGroup', option_group, 'priceDelta', price_delta)), '[]'::jsonb)
      into option_count, extra_price, options_snapshot
    from public.item_options
    where menu_item_id = selected_item and id in (select jsonb_array_elements_text(option_ids)::uuid);

    if option_count <> jsonb_array_length(option_ids) then
      raise exception 'invalid option for menu item' using errcode = '22023';
    end if;

    if menu_rec.sale_unit = 'weight' then
      selected_weight_g := (item ->> 'weight_g')::integer;
      if selected_weight_g is null or selected_weight_g < menu_rec.min_weight_g then
        raise exception 'weight_g must be at least %g', menu_rec.min_weight_g using errcode = '22023';
      end if;
      if (selected_weight_g % menu_rec.step_g) <> 0 then
        raise exception 'weight_g must be a multiple of %g', menu_rec.step_g using errcode = '22023';
      end if;
      if menu_rec.price_per_kg is null then
        raise exception 'price_per_kg is not configured for weight item' using errcode = '22023';
      end if;

      computed_line_total := public.calc_weight_line_total(menu_rec.price_per_kg, selected_weight_g, extra_price);

      insert into public.order_items (
        order_id,
        menu_item_id,
        quantity,
        ordered_weight_g,
        actual_weight_g,
        is_estimated,
        selected_options,
        note,
        unit_price,
        options_price,
        line_total
      )
      values (
        created_order.id,
        selected_item,
        1,
        selected_weight_g,
        null,
        true,
        options_snapshot,
        coalesce(item ->> 'note', ''),
        menu_rec.price_per_kg,
        extra_price,
        computed_line_total
      );
      running_total := running_total + computed_line_total;
    else
      selected_quantity := (item ->> 'quantity')::integer;
      if selected_quantity is null or selected_quantity < 1 then
        raise exception 'quantity must be positive' using errcode = '22023';
      end if;

      computed_line_total := (menu_rec.price + extra_price) * selected_quantity;

      insert into public.order_items (
        order_id,
        menu_item_id,
        quantity,
        ordered_weight_g,
        actual_weight_g,
        is_estimated,
        selected_options,
        note,
        unit_price,
        options_price,
        line_total
      )
      values (
        created_order.id,
        selected_item,
        selected_quantity,
        null,
        null,
        false,
        options_snapshot,
        coalesce(item ->> 'note', ''),
        menu_rec.price,
        extra_price,
        computed_line_total
      );
      running_total := running_total + computed_line_total;
    end if;
  end loop;

  update public.orders set total_amount = running_total where id = created_order.id returning * into created_order;
  return created_order;
end;
$$;

-- Admin-only atomic weighing RPC: updates actual_weight_g, line_total, is_estimated=false, and order total_amount in one transaction.
create or replace function public.set_order_item_actual_weight(
  p_order_item_id uuid,
  p_actual_weight_g integer
) returns jsonb
language plpgsql security invoker set search_path = public
as $$
declare
  oi_rec public.order_items;
  ord_rec public.orders;
  new_line_total integer;
  new_order_total integer;
begin
  if p_actual_weight_g is null or p_actual_weight_g <= 0 then
    raise exception 'actual_weight_g must be a positive integer (grams)' using errcode = '22023';
  end if;

  select * into oi_rec
  from public.order_items
  where id = p_order_item_id
  for update;

  if oi_rec.id is null then
    raise exception 'order item not found' using errcode = 'P0002';
  end if;

  if oi_rec.ordered_weight_g is null then
    raise exception 'order item is not sold by weight' using errcode = '22023';
  end if;

  select * into ord_rec
  from public.orders
  where id = oi_rec.order_id
  for update;

  if ord_rec.status in ('paid', 'cancelled') then
    raise exception 'cannot update weight for paid or cancelled order' using errcode = 'P0001';
  end if;

  new_line_total := public.calc_weight_line_total(oi_rec.unit_price, p_actual_weight_g, oi_rec.options_price);

  update public.order_items
  set actual_weight_g = p_actual_weight_g,
      is_estimated = false,
      line_total = new_line_total
  where id = oi_rec.id
  returning * into oi_rec;

  select coalesce(sum(line_total), 0)::integer
    into new_order_total
  from public.order_items
  where order_id = ord_rec.id;

  update public.orders
  set total_amount = new_order_total
  where id = ord_rec.id
  returning * into ord_rec;

  return jsonb_build_object(
    'order_item', jsonb_build_object(
      'id', oi_rec.id,
      'order_id', oi_rec.order_id,
      'menu_item_id', oi_rec.menu_item_id,
      'weight_g', oi_rec.ordered_weight_g,
      'ordered_weight_g', oi_rec.ordered_weight_g,
      'actual_weight_g', oi_rec.actual_weight_g,
      'is_estimated', oi_rec.is_estimated,
      'unit_price', oi_rec.unit_price,
      'options_price', oi_rec.options_price,
      'line_total', oi_rec.line_total
    ),
    'order', jsonb_build_object(
      'id', ord_rec.id,
      'status', ord_rec.status,
      'total_amount', ord_rec.total_amount
    )
  );
end;
$$;

grant execute on function public.calc_weight_line_total(integer, integer, integer) to anon, authenticated, service_role;
grant execute on function public.create_order(jsonb, integer, uuid) to anon, authenticated, service_role;
grant execute on function public.set_order_item_actual_weight(uuid, integer) to authenticated, service_role;
revoke execute on function public.set_order_item_actual_weight(uuid, integer) from anon, public;

-- Update seeded ốc / hải sản dishes (9 weight-based dishes + portion sides & drinks) idempotently.
update public.menu_items set sale_unit = 'weight', price_per_kg = 420000, price = 42000, min_weight_g = 200, step_g = 100
  where id = '40000000-0000-0000-0000-000000000001';
update public.menu_items set sale_unit = 'weight', price_per_kg = 420000, price = 42000, min_weight_g = 200, step_g = 100
  where id = '40000000-0000-0000-0000-000000000002';
update public.menu_items set sale_unit = 'weight', price_per_kg = 390000, price = 39000, min_weight_g = 200, step_g = 100
  where id = '40000000-0000-0000-0000-000000000003';
update public.menu_items set sale_unit = 'weight', price_per_kg = 280000, price = 28000, min_weight_g = 200, step_g = 100
  where id = '40000000-0000-0000-0000-000000000004';
update public.menu_items set sale_unit = 'weight', price_per_kg = 280000, price = 28000, min_weight_g = 200, step_g = 100
  where id = '40000000-0000-0000-0000-000000000005';
update public.menu_items set sale_unit = 'weight', price_per_kg = 300000, price = 30000, min_weight_g = 200, step_g = 100
  where id = '40000000-0000-0000-0000-000000000006';
update public.menu_items set sale_unit = 'weight', price_per_kg = 320000, price = 32000, min_weight_g = 200, step_g = 100
  where id = '40000000-0000-0000-0000-000000000008';
update public.menu_items set sale_unit = 'weight', price_per_kg = 550000, price = 55000, min_weight_g = 300, step_g = 100
  where id = '40000000-0000-0000-0000-000000000010';
update public.menu_items set sale_unit = 'weight', price_per_kg = 480000, price = 48000, min_weight_g = 300, step_g = 100
  where id = '40000000-0000-0000-0000-000000000011';

-- Add 2 portion-based drinks into category 5 (Rau & ăn kèm) if category exists and items don't exist yet.
insert into public.menu_items (id, category_id, name, description, price, sale_unit, price_per_kg, min_weight_g, step_g, image_url, is_available)
select '40000000-0000-0000-0000-000000000016', '30000000-0000-0000-0000-000000000005', 'Bia Tiger lon', 'Bia ướp lạnh uống kèm hải sản', 25000, 'portion', null, 100, 100, null, true
where exists (select 1 from public.categories where id = '30000000-0000-0000-0000-000000000005')
on conflict (id) do nothing;

insert into public.menu_items (id, category_id, name, description, price, sale_unit, price_per_kg, min_weight_g, step_g, image_url, is_available)
select '40000000-0000-0000-0000-000000000017', '30000000-0000-0000-0000-000000000005', 'Trà tắc mật ong', 'Ly trà tắc mát lạnh', 20000, 'portion', null, 100, 100, null, true
where exists (select 1 from public.categories where id = '30000000-0000-0000-0000-000000000005')
on conflict (id) do nothing;
