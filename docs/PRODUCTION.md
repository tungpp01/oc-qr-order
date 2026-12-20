# Hướng dẫn triển khai Production — Sáng Ốc

Tài liệu này mô tả đầy đủ quy trình dựng môi trường **Production** tách biệt hoàn toàn với môi trường Dev/Test.

---

## 1. Tạo project Supabase Production

1. Đăng nhập [Supabase Dashboard](https://supabase.com/dashboard) và bấm **New project**.
2. Chọn Region gần Việt Nam nhất (**Singapore — `ap-southeast-1`**).
3. Đặt mật khẩu Database mạnh và lưu vào trình quản lý mật khẩu (không lưu vào repo).
4. Ghi lại 3 thông số tại **Project Settings → API**:
   - `Project URL` (`NEXT_PUBLIC_SUPABASE_URL`)
   - `anon / public` key (`NEXT_PUBLIC_SUPABASE_ANON_KEY`)
   - `service_role` key (`SUPABASE_SERVICE_ROLE_KEY` — **chỉ lưu phía server**)

---

## 2. Chạy toàn bộ Migration theo đúng thứ tự

Chạy từng file trong thư mục `supabase/migrations/` theo đúng thứ tự thời gian (qua Supabase CLI `supabase db push` hoặc dán vào **SQL Editor**):

1. `20261216000000_initial_schema.sql` — bảng cốt lõi, RLS, trigger trạng thái đơn
2. `20261218000000_hardening_admin_requests.sql` — giá snapshot, `table_requests`, xoay token, Realtime
3. `20261218000001_configurable_order_rate_and_qr.sql` — giới hạn rate limit phía server
4. `20261218000002_table_lookup_and_request_note.sql` — ghi chú yêu cầu bàn (`<= 100` ký tự)
5. `20261218000003_grant_service_role.sql` — cấp quyền cho `service_role`
6. `20261218000004_admin_reads_order_items.sql` — RLS admin đọc `order_items`
7. `20261220000000_round4_sessions_idempotency_reports.sql` — `table_sessions`, `idempotency_key`, `cancel_reason`, `settings`, RLS theo phiên
8. `20261220010000_weight_based_items.sql` — lịch sử migration (được gỡ ở bước 10)
9. `20261220010500_grant_admin_update_order_items.sql` — lịch sử migration (được gỡ ở bước 10)
10. `20261220020000_remove_weight_based_items.sql` — khôi phục bán theo món giá cố định
11. `20261220030000_update_menu_categories_sang_oc.sql` — 4 nhóm món (`Ốc`, `Món nướng`, `Món lẩu`, `Khác`)
12. `20261220040000_round5_bills_vietqr.sql` — bảng `bills`, cấu hình ngân hàng/phí dịch vụ, RPC chốt/thanh toán/hủy bill, RLS & Realtime

---

## 3. Nạp dữ liệu khởi tạo Production (`seed-prod.sql`)

- Chạy duy nhất file **`supabase/seed-prod.sql`** trên SQL Editor của project Production.
- File này tạo 15 bàn với token UUID ngẫu nhiên (`gen_random_uuid()`), 4 nhóm món và danh sách món ban đầu; **không** chứa đơn hàng mẫu, **không** chứa thông tin ngân hàng và **không** tạo tài khoản admin.
- **Tuyệt đối không chạy `supabase/seed-dev.sql` trên production.**

---

## 4. Tạo tài khoản Admin đầu tiên & Tắt đăng ký công khai

### 4.1. Tạo tài khoản Admin đầu tiên

1. Vào **Supabase Dashboard → Authentication → Users → Add user → Create new user**:
   - **Email**: `admin@sangoc.vn` *(người dùng chỉ cần gõ `ADMIN` ở màn hình `/admin/login`)*
   - **Password**: tự đặt mật khẩu mạnh (tối thiểu 12 ký tự, gồm chữ hoa, chữ thường, số, ký tự đặc biệt).
   - Bật **Auto Confirm User**.
2. Chạy câu SQL sau trong **SQL Editor** để gán quyền `admin` vào `raw_app_meta_data`:

```sql
update auth.users
set raw_app_meta_data = coalesce(raw_app_meta_data, '{}'::jsonb) || '{"role":"admin"}'::jsonb
where email = 'admin@sangoc.vn';
```

### 4.2. Tắt đăng ký công khai (Bắt buộc)

1. Vào **Supabase Dashboard → Authentication → Providers → Email**.
2. Tắt mục **Allow new users to sign up** (hoặc trong **Authentication → Sign In / Up → User Signups**).
3. Lưu cấu hình để không ai bên ngoài có thể tự đăng ký tài khoản.

---

## 5. Biến môi trường trên Vercel (Production & Preview)

Vào **Vercel Project → Settings → Environment Variables** và cấu hình tách biệt theo môi trường:

| Biến môi trường | Production | Preview | Ghi chú bảo mật |
|---|---|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | URL project Supabase **Prod** | URL project Supabase **Dev** | Công khai trên trình duyệt |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Anon key project **Prod** | Anon key project **Dev** | Công khai, bị kiểm soát bởi RLS |
| `SUPABASE_SERVICE_ROLE_KEY` | Service role key **Prod** | Service role key **Dev** | **CHỈ SERVER — tuyệt đối không thêm tiền tố `NEXT_PUBLIC_`** |
| `BASE_URL` | Domain production (vd: `https://sangoc.vn`) | URL preview Vercel | Dùng sinh URL trong mã QR tại `/admin/tables` |
| `ORDER_RATE_LIMIT_PER_MINUTE` | `10` | `10` | Giới hạn số order/phút mỗi bàn |
| `NEXT_PUBLIC_SHOP_NAME` | `Sáng Ốc` | `Sáng Ốc` | Tên thương hiệu hiển thị |
| `NEXT_PUBLIC_USE_MOCK` | *(không đặt / `false`)* | *(không đặt / `false`)* | Luôn bị tắt cứng trong `NODE_ENV=production` |

---

## 6. Cấu hình sau khi deploy lần đầu

1. Truy cập `https://<domain-prod>/admin/login` và đăng nhập bằng tài khoản `ADMIN` vừa tạo.
2. Vào `/admin/settings` để nhập **Ngân hàng nhận tiền**, **Số tài khoản**, **Tên chủ tài khoản**, **Tiền tố chuyển khoản** (`SANGOC`) và **Phí dịch vụ (%)**.
3. Vào `/admin/menu` để rà soát giá bán và hình ảnh món thật của quán.
4. Vào `/admin/tables` bấm **In tất cả QR (Khổ A4)** để in mã QR dán lên từng bàn.

---

## 7. Bảo vệ chống chạy nhầm Integration Test lên Production

- Bộ integration test (`tests/supabase.integration.test.ts`) **mặc định bị bỏ qua** trừ khi đặt rõ `SUPABASE_TEST_ALLOW=true`.
- Test sẽ **từ chối chạy ngay lập tức (ném lỗi)** nếu:
  - `NODE_ENV=production` hoặc `VERCEL_ENV=production`, hoặc
  - `SUPABASE_TEST_URL` trùng với `SUPABASE_PROD_URL` (hoặc trùng `NEXT_PUBLIC_SUPABASE_URL` khi ở môi trường production).
