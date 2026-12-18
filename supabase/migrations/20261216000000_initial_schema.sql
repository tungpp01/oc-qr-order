-- QR ordering schema. The client sends the QR token in x-table-token.
create extension if not exists pgcrypto;

create type public.order_status as enum ('new', 'preparing', 'served', 'paid', 'cancelled');

create table public.tables (
  id uuid primary key default gen_random_uuid(),
  table_number integer not null unique check (table_number > 0),
  token uuid not null unique default gen_random_uuid()
);

create table public.categories (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,
  sort_order integer not null default 0
);

create table public.menu_items (
  id uuid primary key default gen_random_uuid(),
  category_id uuid not null references public.categories(id) on delete restrict,
  name text not null,
  description text not null default '',
  price integer not null check (price >= 0),
  image_url text,
  is_available boolean not null default true,
  created_at timestamptz not null default now()
);

create table public.item_options (
  id uuid primary key default gen_random_uuid(),
  menu_item_id uuid not null references public.menu_items(id) on delete cascade,
  name text not null,
  option_group text not null check (option_group in ('spice', 'sauce', 'preparation')),
  price_delta integer not null default 0,
  unique (menu_item_id, option_group, name)
);

create table public.orders (
  id uuid primary key default gen_random_uuid(),
  table_id uuid not null references public.tables(id) on delete restrict,
  status public.order_status not null default 'new',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.order_items (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders(id) on delete cascade,
  menu_item_id uuid not null references public.menu_items(id) on delete restrict,
  quantity integer not null check (quantity > 0),
  selected_options jsonb not null default '[]'::jsonb check (jsonb_typeof(selected_options) = 'array'),
  note text not null default ''
);

create index orders_table_created_at_idx on public.orders (table_id, created_at desc);
create index order_items_order_id_idx on public.order_items (order_id);

-- Read the QR token supplied by PostgREST/SSR as a request header.
create function public.current_table_token() returns uuid
language sql stable
as $$
  select nullif(current_setting('request.headers', true)::jsonb ->> 'x-table-token', '')::uuid
$$;

create function public.is_admin() returns boolean
language sql stable
as $$
  select coalesce((auth.jwt() -> 'app_metadata' ->> 'role') = 'admin', false)
$$;

-- SECURITY DEFINER avoids RLS recursion while exposing only a boolean.
create function public.token_owns_table(target_table_id uuid) returns boolean
language sql stable security definer set search_path = public
as $$
  select exists (
    select 1 from public.tables
    where id = target_table_id and token = public.current_table_token()
  )
$$;

create function public.token_owns_order(target_order_id uuid) returns boolean
language sql stable security definer set search_path = public
as $$
  select exists (
    select 1 from public.orders o
    join public.tables t on t.id = o.table_id
    where o.id = target_order_id and t.token = public.current_table_token()
  )
$$;

create function public.set_order_updated_at() returns trigger
language plpgsql as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create function public.enforce_order_transition() returns trigger
language plpgsql as $$
begin
  if new.status = old.status then return new; end if;
  if (old.status = 'new' and new.status in ('preparing', 'cancelled'))
     or (old.status = 'preparing' and new.status in ('served', 'cancelled'))
     or (old.status = 'served' and new.status = 'paid') then
    return new;
  end if;
  raise exception 'invalid order status transition: % -> %', old.status, new.status
    using errcode = '22023';
end;
$$;

create trigger orders_set_updated_at before update on public.orders
for each row execute function public.set_order_updated_at();
create trigger orders_enforce_transition before update of status on public.orders
for each row execute function public.enforce_order_transition();

-- Atomic guest checkout. RLS policies below still enforce the table token.
create function public.create_order(p_items jsonb) returns public.orders
language plpgsql security invoker set search_path = public
as $$
declare
  created_order public.orders;
  item jsonb;
  selected_item uuid;
  selected_quantity integer;
begin
  if jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) = 0 then
    raise exception 'items must be a non-empty array' using errcode = '22023';
  end if;

  insert into public.orders (table_id)
  select id from public.tables where token = public.current_table_token()
  returning * into created_order;
  if created_order.id is null then raise exception 'invalid table token' using errcode = '22023'; end if;

  for item in select value from jsonb_array_elements(p_items) loop
    selected_item := (item ->> 'menuItemId')::uuid;
    selected_quantity := (item ->> 'quantity')::integer;
    if selected_quantity is null or selected_quantity < 1 then
      raise exception 'quantity must be positive' using errcode = '22023';
    end if;
    if not exists (select 1 from public.menu_items where id = selected_item and is_available) then
      raise exception 'menu item is unavailable' using errcode = '22023';
    end if;
    insert into public.order_items (order_id, menu_item_id, quantity, selected_options, note)
    values (created_order.id, selected_item, selected_quantity,
      coalesce(item -> 'selectedOptions', '[]'::jsonb), coalesce(item ->> 'note', ''));
  end loop;
  return created_order;
end;
$$;

alter table public.tables enable row level security;
alter table public.categories enable row level security;
alter table public.menu_items enable row level security;
alter table public.item_options enable row level security;
alter table public.orders enable row level security;
alter table public.order_items enable row level security;

create policy "guest reads own table" on public.tables for select using (token = public.current_table_token());
create policy "public reads categories" on public.categories for select using (true);
create policy "public reads menu" on public.menu_items for select using (true);
create policy "public reads options" on public.item_options for select using (true);
create policy "admin manages categories" on public.categories for all to authenticated using (public.is_admin()) with check (public.is_admin());
create policy "admin manages menu" on public.menu_items for all to authenticated using (public.is_admin()) with check (public.is_admin());
create policy "admin manages options" on public.item_options for all to authenticated using (public.is_admin()) with check (public.is_admin());
create policy "guest reads own orders" on public.orders for select using (public.token_owns_table(table_id));
create policy "admin reads orders" on public.orders for select to authenticated using (public.is_admin());
create policy "guest creates own orders" on public.orders for insert with check (public.token_owns_table(table_id));
create policy "admin updates order status" on public.orders for update to authenticated using (public.is_admin()) with check (public.is_admin());
create policy "guest reads own order items" on public.order_items for select using (public.token_owns_order(order_id));
create policy "guest creates own order items" on public.order_items for insert with check (public.token_owns_order(order_id));

grant usage on schema public to anon, authenticated;
grant select on public.categories, public.menu_items, public.item_options, public.tables, public.orders, public.order_items to anon, authenticated;
grant insert on public.orders, public.order_items to anon, authenticated;
grant insert, update, delete on public.categories, public.menu_items, public.item_options to authenticated;
grant update on public.orders to authenticated;
grant execute on function public.create_order(jsonb) to anon, authenticated;
