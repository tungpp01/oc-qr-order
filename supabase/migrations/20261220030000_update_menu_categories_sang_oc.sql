-- Organize menu into 4 categories for Sáng Ốc: Ốc, Món nướng, Món lẩu, Khác.

update public.categories set name = 'Ốc', sort_order = 1
  where id = '30000000-0000-0000-0000-000000000001';
update public.categories set name = 'Món nướng', sort_order = 2
  where id = '30000000-0000-0000-0000-000000000002';
update public.categories set name = 'Món lẩu', sort_order = 3
  where id = '30000000-0000-0000-0000-000000000003';
update public.categories set name = 'Khác', sort_order = 4
  where id = '30000000-0000-0000-0000-000000000004';

-- Re-map seeded menu items into the 4 categories:
-- Ốc (0001)
update public.menu_items set category_id = '30000000-0000-0000-0000-000000000001'
  where id in (
    '40000000-0000-0000-0000-000000000001',
    '40000000-0000-0000-0000-000000000002',
    '40000000-0000-0000-0000-000000000003',
    '40000000-0000-0000-0000-000000000004',
    '40000000-0000-0000-0000-000000000005',
    '40000000-0000-0000-0000-000000000007',
    '40000000-0000-0000-0000-000000000008',
    '40000000-0000-0000-0000-000000000010',
    '40000000-0000-0000-0000-000000000011',
    '40000000-0000-0000-0000-000000000012'
  );

-- Món nướng (0002)
update public.menu_items set category_id = '30000000-0000-0000-0000-000000000002'
  where id in (
    '40000000-0000-0000-0000-000000000006',
    '40000000-0000-0000-0000-000000000009',
    '40000000-0000-0000-0000-000000000015'
  );

-- Khác (0004): move sides, drinks, and any remaining items from old category 0005
update public.menu_items set category_id = '30000000-0000-0000-0000-000000000004'
  where category_id = '30000000-0000-0000-0000-000000000005'
     or id in (
       '40000000-0000-0000-0000-000000000013',
       '40000000-0000-0000-0000-000000000014',
       '40000000-0000-0000-0000-000000000016',
       '40000000-0000-0000-0000-000000000017'
     );

-- Add sample dishes for Món lẩu (0003)
insert into public.menu_items (id, category_id, name, description, price, image_url, is_available)
select '40000000-0000-0000-0000-000000000018', '30000000-0000-0000-0000-000000000003', 'Lẩu thái hải sản', 'Nước lẩu chua cay cùng tôm, mực, nghêu và rau tươi', 280000, null, true
where exists (select 1 from public.categories where id = '30000000-0000-0000-0000-000000000003')
on conflict (id) do nothing;

insert into public.menu_items (id, category_id, name, description, price, image_url, is_available)
select '40000000-0000-0000-0000-000000000019', '30000000-0000-0000-0000-000000000003', 'Lẩu ốc chuối đậu', 'Nước lẩu thanh đậm đà kèm ốc tươi, đậu phụ và chuối xanh', 260000, null, true
where exists (select 1 from public.categories where id = '30000000-0000-0000-0000-000000000003')
on conflict (id) do nothing;

-- Remove old 5th category now that it has no items
delete from public.categories
  where id = '30000000-0000-0000-0000-000000000005'
    and not exists (
      select 1 from public.menu_items where category_id = '30000000-0000-0000-0000-000000000005'
    );
