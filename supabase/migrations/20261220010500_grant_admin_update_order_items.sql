-- Allow authenticated admins (checked by public.is_admin()) to update order_items (for weighing actual_weight_g).

grant update on public.order_items to authenticated;

create policy "admin updates order items" on public.order_items
  for update to authenticated
  using (public.is_admin())
  with check (public.is_admin());
