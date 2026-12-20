-- Round 5: Bills table, bank/service-fee settings, VietQR support, atomic bill RPCs, and RLS.

alter table public.settings
  add column if not exists service_fee_percent integer not null default 0
    check (service_fee_percent >= 0 and service_fee_percent <= 100),
  add column if not exists bank_bin text not null default '',
  add column if not exists bank_name text not null default '',
  add column if not exists bank_account_number text not null default '',
  add column if not exists bank_account_name text not null default '',
  add column if not exists transfer_prefix text not null default 'SANGOC';

create table public.bills (
  id uuid primary key default gen_random_uuid(),
  session_id uuid not null references public.table_sessions(id) on delete restrict,
  table_id uuid not null references public.tables(id) on delete restrict,
  bill_date date not null default ((now() at time zone 'Asia/Ho_Chi_Minh')::date),
  bill_seq integer not null check (bill_seq > 0),
  bill_code text not null,
  items_snapshot jsonb not null default '[]'::jsonb,
  subtotal integer not null check (subtotal >= 0),
  discount_amount integer not null default 0 check (discount_amount >= 0),
  discount_reason text not null default '',
  service_fee_percent integer not null default 0 check (service_fee_percent >= 0 and service_fee_percent <= 100),
  service_fee_amount integer not null default 0 check (service_fee_amount >= 0),
  total integer not null check (total >= 0),
  status text not null default 'open' check (status in ('open', 'paid', 'void')),
  paid_method text check (paid_method is null or paid_method in ('cash', 'transfer')),
  void_reason text not null default '',
  force_reason text not null default '',
  created_at timestamptz not null default now(),
  paid_at timestamptz,
  voided_at timestamptz,
  created_by uuid
);

create unique index bills_one_open_per_session_idx
  on public.bills (session_id)
  where status = 'open';

create unique index bills_date_seq_idx
  on public.bills (bill_date, bill_seq);

create index bills_session_created_idx
  on public.bills (session_id, created_at desc);

create index bills_paid_at_idx
  on public.bills (paid_at desc)
  where status = 'paid';

-- Enforce bill immutability once paid or void.
create or replace function public.enforce_bill_immutability() returns trigger
language plpgsql as $$
begin
  if old.status in ('paid', 'void') then
    raise exception 'cannot modify a paid or void bill' using errcode = 'P0001';
  end if;
  if new.status = 'paid' and (new.paid_method is null or new.paid_method not in ('cash', 'transfer')) then
    raise exception 'paid_method must be cash or transfer when paying a bill' using errcode = '22023';
  end if;
  if new.status = 'void' and btrim(coalesce(new.void_reason, '')) = '' then
    raise exception 'void_reason is required when voiding a bill' using errcode = '22023';
  end if;
  return new;
end;
$$;

create trigger bills_immutability_trigger
  before update on public.bills
  for each row execute function public.enforce_bill_immutability();

-- Allow pay_bill RPC to settle force-billed orders cleanly while keeping strict transitions for normal calls.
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
    return new;
  end if;
  raise exception 'invalid order status transition: % -> %', old.status, new.status
    using errcode = '22023';
end;
$$;

-- Update create_order to block new orders once a bill has been finalized for the active session.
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

  if exists (
    select 1 from public.bills
    where session_id = current_session_id and status in ('open', 'paid')
  ) then
    raise exception 'bill already finalized for this table session' using errcode = 'P0001';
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

-- Finalize (chốt) bill for an open table session.
create or replace function public.finalize_session_bill(
  p_session_id uuid,
  p_discount_amount integer default 0,
  p_discount_reason text default '',
  p_force boolean default false,
  p_force_reason text default '',
  p_created_by uuid default null
) returns public.bills
language plpgsql security invoker set search_path = public
as $$
declare
  sess public.table_sessions;
  unfinished_count integer;
  v_items jsonb;
  v_subtotal integer;
  v_discount integer := coalesce(p_discount_amount, 0);
  v_fee_percent integer := 0;
  v_discounted_base integer;
  v_fee_amount integer;
  v_total integer;
  v_today date := (now() at time zone 'Asia/Ho_Chi_Minh')::date;
  v_seq integer;
  v_code text;
  created_bill public.bills;
begin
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

  if exists (
    select 1 from public.bills
    where session_id = p_session_id and status in ('open', 'paid')
  ) then
    raise exception 'an open or paid bill already exists for this session' using errcode = 'P0001';
  end if;

  select count(*) into unfinished_count
  from public.orders
  where session_id = p_session_id and status in ('new', 'preparing');

  if unfinished_count > 0 then
    if not coalesce(p_force, false) or btrim(coalesce(p_force_reason, '')) = '' then
      raise exception 'cannot finalize bill while orders are still new or preparing (pass force=true and force_reason)'
        using errcode = 'P0001';
    end if;
  end if;

  select
    coalesce(
      jsonb_agg(
        jsonb_build_object(
          'order_item_id', oi.id,
          'menu_item_id', oi.menu_item_id,
          'name', coalesce(mi.name, 'Món ăn'),
          'quantity', oi.quantity,
          'selected_options', oi.selected_options,
          'note', oi.note,
          'unit_price', oi.unit_price,
          'options_price', oi.options_price,
          'line_total', oi.line_total
        ) order by o.created_at asc, oi.id asc
      ),
      '[]'::jsonb
    ),
    coalesce(sum(oi.line_total), 0)::integer
  into v_items, v_subtotal
  from public.orders o
  join public.order_items oi on oi.order_id = o.id
  left join public.menu_items mi on mi.id = oi.menu_item_id
  where o.session_id = p_session_id
    and o.status <> 'cancelled';

  if jsonb_array_length(v_items) = 0 then
    raise exception 'cannot finalize bill for a session with no active items' using errcode = '22023';
  end if;

  if v_discount < 0 or v_discount > v_subtotal then
    raise exception 'discount_amount must be between 0 and subtotal' using errcode = '22023';
  end if;
  if v_discount > 0 and btrim(coalesce(p_discount_reason, '')) = '' then
    raise exception 'discount_reason is required when discount_amount > 0' using errcode = '22023';
  end if;

  select coalesce(service_fee_percent, 0) into v_fee_percent from public.settings where id = 1;
  v_discounted_base := greatest(0, v_subtotal - v_discount);
  v_fee_amount := round((v_discounted_base::numeric * v_fee_percent::numeric) / 100.0)::integer;
  v_total := v_discounted_base + v_fee_amount;

  perform pg_advisory_xact_lock(hashtext('bill_seq_' || v_today::text));
  select coalesce(max(bill_seq), 0) + 1 into v_seq
  from public.bills
  where bill_date = v_today;
  v_code := lpad(v_seq::text, 4, '0');

  insert into public.bills (
    session_id,
    table_id,
    bill_date,
    bill_seq,
    bill_code,
    items_snapshot,
    subtotal,
    discount_amount,
    discount_reason,
    service_fee_percent,
    service_fee_amount,
    total,
    status,
    force_reason,
    created_by
  )
  values (
    p_session_id,
    sess.table_id,
    v_today,
    v_seq,
    v_code,
    v_items,
    v_subtotal,
    v_discount,
    btrim(coalesce(p_discount_reason, '')),
    v_fee_percent,
    v_fee_amount,
    v_total,
    'open',
    btrim(coalesce(p_force_reason, '')),
    p_created_by
  )
  returning * into created_bill;

  return created_bill;
end;
$$;

-- Mark bill paid, mark all active orders in session paid, and close table session atomically.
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
  set closed_at = now()
  where id = v_bill.session_id
    and closed_at is null;

  return v_bill;
end;
$$;

-- Void an open bill with mandatory reason so session can be re-billed.
create or replace function public.void_bill(
  p_bill_id uuid,
  p_reason text
) returns public.bills
language plpgsql security invoker set search_path = public
as $$
declare
  v_bill public.bills;
begin
  if btrim(coalesce(p_reason, '')) = '' then
    raise exception 'reason is required when voiding a bill' using errcode = '22023';
  end if;

  select * into v_bill
  from public.bills
  where id = p_bill_id
  for update;

  if v_bill.id is null then
    raise exception 'bill not found' using errcode = 'P0002';
  end if;
  if v_bill.status <> 'open' then
    raise exception 'only open bills can be voided' using errcode = 'P0001';
  end if;

  update public.bills
  set status = 'void',
      void_reason = left(btrim(p_reason), 200),
      voided_at = now()
  where id = p_bill_id
  returning * into v_bill;

  return v_bill;
end;
$$;

-- RLS & Grants for bills
alter table public.bills enable row level security;

create policy "guest reads own active open bill" on public.bills
  for select to anon
  using (status = 'open' and public.token_owns_active_session(session_id));

create policy "admin manages bills" on public.bills
  for all to authenticated
  using (public.is_admin())
  with check (public.is_admin());

grant select on public.bills to anon;
grant select, insert, update on public.bills to authenticated, service_role;

grant execute on function public.create_order(jsonb, integer, uuid) to anon, authenticated, service_role;
grant execute on function public.finalize_session_bill(uuid, integer, text, boolean, text, uuid) to authenticated, service_role;
grant execute on function public.pay_bill(uuid, text) to authenticated, service_role;
grant execute on function public.void_bill(uuid, text) to authenticated, service_role;

revoke execute on function public.finalize_session_bill(uuid, integer, text, boolean, text, uuid) from anon, public;
revoke execute on function public.pay_bill(uuid, text) from anon, public;
revoke execute on function public.void_bill(uuid, text) from anon, public;

-- Publish bills changes to Supabase Realtime so guest bill page updates when staff finalizes/pays/voids
alter publication supabase_realtime add table public.bills;
