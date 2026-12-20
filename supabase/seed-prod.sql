-- Production seed for Sáng Ốc:
-- ONLY real tables (with random unpredictable UUID tokens), 4 menu categories, and fixed-price menu items.
-- Contains NO sample orders, NO test sessions, NO bank info, NO admin accounts, and NO passwords.

-- 15 tables with cryptographically random UUID tokens
insert into public.tables (table_number, token)
select n, gen_random_uuid()
from generate_series(1, 15) as n
on conflict (table_number) do nothing;

-- 4 categories: Ốc, Món nướng, Món lẩu, Khác
insert into public.categories (id, name, sort_order) values
  ('30000000-0000-0000-0000-000000000001', 'Ốc', 1),
  ('30000000-0000-0000-0000-000000000002', 'Món nướng', 2),
  ('30000000-0000-0000-0000-000000000003', 'Món lẩu', 3),
  ('30000000-0000-0000-0000-000000000004', 'Khác', 4)
on conflict (id) do nothing;

-- Initial menu items (admins can edit/add/remove at /admin/menu after deployment)
insert into public.menu_items (id, category_id, name, description, price, image_url, is_available) values
  -- Ốc
  ('40000000-0000-0000-0000-000000000001', '30000000-0000-0000-0000-000000000001', 'Ốc hương xào bơ tỏi', 'Ốc hương tươi xào bơ tỏi thơm', 120000, null, true),
  ('40000000-0000-0000-0000-000000000002', '30000000-0000-0000-0000-000000000001', 'Ốc hương cháy tỏi', 'Ốc hương rang tỏi', 120000, null, true),
  ('40000000-0000-0000-0000-000000000003', '30000000-0000-0000-0000-000000000001', 'Ốc hương hấp sả', 'Hấp cùng sả tươi', 110000, null, true),
  ('40000000-0000-0000-0000-000000000004', '30000000-0000-0000-0000-000000000001', 'Ốc móng tay xào rau muống', 'Rau muống giòn', 85000, null, true),
  ('40000000-0000-0000-0000-000000000005', '30000000-0000-0000-0000-000000000001', 'Ốc móng tay xào me', 'Vị me chua ngọt', 85000, null, true),
  ('40000000-0000-0000-0000-000000000007', '30000000-0000-0000-0000-000000000001', 'Nghêu hấp sả', 'Nghêu tươi hấp sả ớt', 70000, null, true),
  ('40000000-0000-0000-0000-000000000008', '30000000-0000-0000-0000-000000000001', 'Sò huyết rang me', 'Sò huyết sốt me', 95000, null, true),
  ('40000000-0000-0000-0000-000000000010', '30000000-0000-0000-0000-000000000001', 'Cua rang me', 'Cua tươi sốt me', 180000, null, true),
  ('40000000-0000-0000-0000-000000000011', '30000000-0000-0000-0000-000000000001', 'Ghẹ hấp bia', 'Ghẹ hấp bia thơm ngọt', 160000, null, true),
  ('40000000-0000-0000-0000-000000000012', '30000000-0000-0000-0000-000000000001', 'Càng ghẹ rang muối', 'Càng ghẹ giòn mặn', 130000, null, true),
  -- Món nướng
  ('40000000-0000-0000-0000-000000000006', '30000000-0000-0000-0000-000000000002', 'Ốc móng tay nướng mỡ hành', 'Nướng mỡ hành đậu phộng', 90000, null, true),
  ('40000000-0000-0000-0000-000000000009', '30000000-0000-0000-0000-000000000002', 'Sò điệp nướng phô mai', 'Sò điệp nướng béo thơm', 110000, null, true),
  ('40000000-0000-0000-0000-000000000015', '30000000-0000-0000-0000-000000000002', 'Đậu bắp nướng', 'Đậu bắp nướng mỡ hành', 40000, null, true),
  -- Món lẩu
  ('40000000-0000-0000-0000-000000000018', '30000000-0000-0000-0000-000000000003', 'Lẩu thái hải sản', 'Nước lẩu chua cay cùng tôm, mực, nghêu và rau tươi', 280000, null, true),
  ('40000000-0000-0000-0000-000000000019', '30000000-0000-0000-0000-000000000003', 'Lẩu ốc chuối đậu', 'Nước lẩu thanh đậm đà kèm ốc tươi, đậu phụ và chuối xanh', 260000, null, true),
  -- Khác
  ('40000000-0000-0000-0000-000000000013', '30000000-0000-0000-0000-000000000004', 'Rau muống xào tỏi', 'Rau muống xào tỏi', 45000, null, true),
  ('40000000-0000-0000-0000-000000000014', '30000000-0000-0000-0000-000000000004', 'Bánh mì', 'Bánh mì nóng giòn', 10000, null, true),
  ('40000000-0000-0000-0000-000000000016', '30000000-0000-0000-0000-000000000004', 'Bia Tiger lon', 'Bia ướp lạnh uống kèm hải sản', 25000, null, true),
  ('40000000-0000-0000-0000-000000000017', '30000000-0000-0000-0000-000000000004', 'Trà tắc mật ong', 'Ly trà tắc mát lạnh', 20000, null, true)
on conflict (id) do nothing;

insert into public.item_options (menu_item_id, name, option_group, price_delta) values
  ('40000000-0000-0000-0000-000000000001', 'Không cay', 'spice', 0),
  ('40000000-0000-0000-0000-000000000001', 'Cay vừa', 'spice', 0),
  ('40000000-0000-0000-0000-000000000001', 'Cay nhiều', 'spice', 0),
  ('40000000-0000-0000-0000-000000000004', 'Xào tỏi', 'preparation', 0),
  ('40000000-0000-0000-0000-000000000004', 'Xào me', 'sauce', 0),
  ('40000000-0000-0000-0000-000000000007', 'Ít cay', 'spice', 0);
