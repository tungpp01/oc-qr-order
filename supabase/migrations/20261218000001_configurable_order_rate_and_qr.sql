-- Only the server API may supply the deployment-configured rate limit.
drop function public.create_order(jsonb);

create function public.create_order(p_items jsonb, p_rate_limit integer) returns public.orders
language plpgsql security definer set search_path = public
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
  if p_rate_limit < 1 or p_rate_limit > 1000 then raise exception 'invalid rate limit' using errcode = '22023'; end if;
  if jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) = 0 then raise exception 'items must be a non-empty array' using errcode = '22023'; end if;
  select id into current_table_id from public.tables where token = public.current_table_token();
  if current_table_id is null then raise exception 'invalid table token' using errcode = '22023'; end if;
  perform pg_advisory_xact_lock(hashtext(current_table_id::text));
  if (select count(*) from public.orders where table_id = current_table_id and created_at >= now() - interval '1 minute') >= p_rate_limit then raise exception 'order rate limit exceeded' using errcode = 'P0001'; end if;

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
      into option_count, extra_price, options_snapshot from public.item_options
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

revoke execute on function public.create_order(jsonb, integer) from public, anon, authenticated;
grant execute on function public.create_order(jsonb, integer) to service_role;
