-- Allow authenticated admins to read all order_items for the kitchen KDS screen.
create policy "admin reads order items" on public.order_items
  for select to authenticated
  using (public.is_admin());
