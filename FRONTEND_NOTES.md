# FRONTEND_NOTES.md — Rà soát checklist, tích hợp & tồn đọng

## 1. Kết quả tự rà soát Checklist (Bước 1)

| Hạng mục kiểm tra | Trạng thái | Chi tiết rà soát |
|---|---|---|
| Trang khách dùng được trên màn hình **360px**, nút bấm to, không cuộn ngang | **Đạt** | Đã kiểm tra ở viewport `360×800`: không có thanh cuộn ngang (`html`/`body` vừa khít khung nhìn), nút `Gọi NV` & `Thanh toán` cao `44px`, nút `+ Thêm` cao `40px`. Đã sửa lỗi nút `+ Thêm` tràn ~15px mép thẻ món ở `MenuCard.tsx` (thu ảnh về `96×96` trên 360px, thêm `overflow-hidden`). |
| Có đủ trạng thái: đang tải, lỗi mạng, món hết hàng, token bàn sai, giỏ trống | **Đạt** | Đã có đầy đủ: màn hình loading khởi tạo, banner lỗi mạng kèm nút **Thử lại**, badge **Tạm hết** + chặn bấm thêm + báo lỗi 400 nếu món hết hàng lúc gửi đơn, màn hình **Mã bàn không hợp lệ** (`401`), trạng thái **Giỏ hàng đang trống** trong `CartSheet`, và lỗi quá nhiều đơn (`429`). |
| Mọi trang `/admin` chuyển về đăng nhập nếu chưa đăng nhập hoặc không có role `admin` | **Đạt** | `app/admin/layout.tsx` bọc `AdminGuard` kiểm tra `app_metadata.role === 'admin'`. Đã xác minh trực tiếp khi chưa đăng nhập: `/admin/kitchen`, `/admin/menu`, `/admin/tables` đều chuyển hướng về `/admin/login?next=...` và không render nội dung bảo vệ. |
| Khóa `service_role` không xuất hiện trong code client (`app`, `components`, `lib` phía client) | **Đạt** | Đã quét đệ quy toàn bộ `*.ts`/`*.tsx` trong `app/`, `components/`, `lib/`: `SUPABASE_SERVICE_ROLE_KEY` chỉ xuất hiện duy nhất tại `lib/supabase/server.ts:5` (file server-only của Codex, không được import ở client). |
| Mock tắt khi `NEXT_PUBLIC_USE_MOCK` không đặt (và tuyệt đối không chạy ở production) | **Đạt** | `isMockEnabled()` tại `lib/api-client.ts` chỉ trả `true` khi `process.env.NODE_ENV !== 'production' && process.env.NEXT_PUBLIC_USE_MOCK === 'true'`. Mặc định tắt; khi tắt, mọi lỗi API hiển thị lỗi thật bằng tiếng Việt. |

## 2. Kết quả kiểm thử trên Supabase dev thật (`quanoc-dev`, tắt `NEXT_PUBLIC_USE_MOCK`)

### 2.1. 9 case Integration Tests (`tests/supabase.integration.test.ts`) — **9/9 PASS**

| # | Test case | Kết quả |
|---|---|---|
| 1 | `creates a valid order` | **PASS** |
| 2 | `ignores a fake client price and calculates the server-side price` | **PASS** |
| 3 | `rejects an unavailable item` | **PASS** |
| 4 | `rejects an invalid table token` | **PASS** |
| 5 | `prevents an anon guest from reading another table order` | **PASS** |
| 6 | `prevents an anon guest from reading another table request` | **PASS** |
| 7 | `prevents a guest from invoking the create-order RPC with an anon key` | **PASS** |
| 8 | `rejects an unauthenticated status update and a skipped state transition` | **PASS** |
| 9 | `rejects the eleventh order in one minute for a table` | **PASS** |

### 2.2. Luồng đầu cuối trên dữ liệu thật (`http://localhost:3008`, `NEXT_PUBLIC_USE_MOCK=false`)

| Bước | Thao tác kiểm thử | Kết quả |
|---|---|---|
| 1 | Mở `/b/20000000-0000-0000-0000-000000000001` (mobile 390×844) | **Đạt** — Không có banner mock, nhận đúng **Bàn 01** từ `GET /api/tables/{token}`, tải đủ 5 nhóm / 15 món từ Supabase. |
| 2 | Thêm 3 món có tùy chọn (`Ốc hương xào bơ tỏi` Cay nhiều + note `Nhiều tỏi phi`, `Ốc móng tay xào rau muống` Xào tỏi + Xào me, `Nghêu hấp sả` Ít cay) và gửi order | **Đạt** — Giỏ hàng hiện 3 món, `Tạm tính 275.000đ`, gửi `POST /api/orders` thành công (HTTP 201). |
| 3 | Kiểm tra giá snapshot ở trang theo dõi đơn của khách | **Đạt** — Hiển thị đúng `275.000đ` và đơn giá từng món từ server (`120.000đ`, `85.000đ`, `70.000đ`), trạng thái `Đã nhận đơn`. |
| 4 | Đăng nhập `/admin/login` bằng Supabase Auth thật (tài khoản `role: admin`) | **Đạt** — Vào `/admin/kitchen`, hiện `Realtime đang kết nối` và `Âm báo: Bật`. |
| 5 | Bếp nhận đơn Bàn 01 → `preparing` → `served` | **Đạt** — Chuyển lần lượt `Đơn mới → Đang chế biến → Chờ thanh toán`. Đã bổ sung RLS policy `admin reads order items` để hiển thị đủ 3 món trên thẻ bếp (đã xác nhận `GET /api/admin/orders` trả đủ 3 `order_items`). |
| 6 | Khách kiểm tra lại `/b/{token}/orders` | **Đạt** — Thấy trạng thái cập nhật `Đã lên món` và tổng `275.000đ`. |
| 7 | Khách bấm **Gọi NV** kèm `note` (`Xin thêm đá lạnh - Cho xin 2 xô đá`) | **Đạt** — `POST /api/table-requests` trả 201, bếp thấy ngay ở cột **Yêu cầu từ bàn** kèm đúng nội dung `note` và bấm **Xong** đóng thành công. |
| 8 | Khách bấm **Yêu cầu thanh toán** → bếp đóng yêu cầu → admin bấm **Đã thanh toán** (`served → paid`) | **Đạt** — `POST /api/table-requests` trả 201 (`Thanh toán Chuyển khoản`), bếp đóng **Xong**, admin chuyển `paid` thành công. |
| 9 | Khách kiểm tra trạng thái cuối trên `/b/{token}/orders` | **Đạt** — Hiển thị trạng thái `Đã thanh toán` (`275.000đ`). |
| 10 | Kiểm tra `/admin/tables` tải QR từ `GET /api/admin/tables/qr` | **Đạt** — HTTP 200, hiển thị đủ 15 bàn & 15 mã QR thật từ server. |

### 2.3. Các lỗi thực tế phát hiện & đã sửa trong đợt chạy live
1. **`supabase/migrations/20261218000003_grant_service_role.sql`**: thiếu `GRANT` quyền bảng/sequence cho `service_role` gây lỗi `42501 permission denied for table categories`.
2. **`lib/supabase/server.ts` (`requireAdmin`)**: gọi `auth.getUser()` trên client đã gắn `global.headers.authorization` (chữ thường) gây trùng header Authorization trên `undici` (`401` cho toàn bộ `/api/admin/*`). Đã tách client sạch `createClient(url, anonKey).auth.getUser(jwt)`.
3. **`supabase/migrations/20261218000004_admin_reads_order_items.sql`**: thiếu RLS policy `"admin reads order items"` khiến `GET /api/admin/orders` trả `order_items: []` trên màn hình bếp.
4. **`lib/format.ts`**: phân biệt lỗi `401` từ API admin (`Phiên đăng nhập quản trị không hợp lệ...`) thay vì hiển thị nhầm thông báo lỗi mã QR bàn.

## 3. Kiểm tra in QR khổ A4 trên `/admin/tables` (Bước 4)
- **Cấu trúc in A4**: **Đạt** — `section.hidden.print:block` có lưới `grid-cols-3` với 15 thẻ bàn (`break-inside: avoid`), mỗi thẻ gồm tiêu đề quán, số bàn **BÀN 01–15**, ảnh QR `data:image/png` trỏ đúng `${baseUrl}/b/${token}` và dòng hướng dẫn quét.
- **Tồn đọng bước 4 (cần thao tác thực tế)**:
  - Trình duyệt tự động trong sandbox không hỗ trợ `emulateMedia('print')` / xuất PDF trực tiếp và không có điện thoại thật để quét.
  - Cần mở `http://localhost:3006/admin/tables` (hoặc URL LAN/Vercel), đổi ô **Base URL** sang địa chỉ mạng LAN/domain thật, nhấn **"In tất cả QR (Khổ A4)"** → chọn **Save as PDF**, sau đó dùng điện thoại thật quét thử mã QR để xác nhận mở đúng trang `/b/{token}`.

## 4. Đề xuất chuyển cho Backend (Codex)
1. **Bổ sung các cột giá snapshot vào `GET /api/orders/status`**: Hiện `app/api/orders/status/route.ts` chỉ select `id,status,created_at,updated_at,order_items(id,menu_item_id,quantity,selected_options,note)`, chưa select `total_amount` và `order_items(unit_price,options_price,line_total)` như `GET /api/admin/orders`. Do frontend đã xóa hoàn toàn logic tự tính lại giá từ menu hiện tại, đề xuất Codex bổ sung 4 cột snapshot này vào `GET /api/orders/status` để trang theo dõi đơn của khách hiển thị đúng giá từ server.
2. **Supabase Realtime cho trang khách với `x-table-token`**: Realtime WebSocket kiểm tra RLS bằng JWT, không truyền custom HTTP header `x-table-token`. Frontend đã kết hợp Realtime + polling 5s cho trang khách; màn hình bếp `/admin/kitchen` dùng Admin JWT nên Realtime hoạt động trực tiếp.

## 5. Kết quả cập nhật & kiểm thử 7 mục đồng bộ API.md mới nhất
- `npx tsc --noEmit`: **0 lỗi**.
- `npm test`: **16 passed** (`security-contract.test.ts` 6/6, `table-lookup-and-requests.test.ts` 4/4, `order-flow.test.ts` 6/6; `supabase.integration.test.ts` 9 skipped).
- Kiểm thử thực tế trên trình duyệt (`http://localhost:3007`, `NEXT_PUBLIC_USE_MOCK=true`):
  1. `/b/bad-token` gọi `GET /api/tables/{token}` → hiển thị ngay **"Mã QR không hợp lệ"** (không fallback `table_number = 0`).
  2. Màn hình `360×800`: nút `+ Thêm` nằm gọn trong thẻ món (cách mép phải `13px`, không tràn).
  3. `ItemOptionsModal` & `CartSheet`: đều gắn nhãn **"Tạm tính"** trước khi gửi đơn.
  4. `OrderStatusPanel` & `TableOrderClient`: chỉ hiển thị giá snapshot server (`total_amount`, `unit_price`, `options_price`, `line_total`) bằng điều kiện `!= null` (hợp lệ cả giá `0đ`), đã xóa logic tính lại từ menu.
  5. `lib/format.ts`: lỗi rate limit `429` lấy trực tiếp từ thông báo server (bỏ hardcode `"5 đơn/phút"`).
  6. `ServiceActionsModal` & `/admin/kitchen`: gửi lý do + ghi chú vào `note` (`maxLength=100`, bộ đếm `.../100`) tới `POST /api/table-requests` và hiển thị `note` trên cột yêu cầu từ bàn của bếp.
  7. `/admin/tables`: lấy URL QR từ `GET /api/admin/tables/qr`, bỏ ô nhập Base URL và `window.location.origin`, bọc `try/catch` cho tạo QR và tải PNG; hiển thị đủ 15 mã QR & URL từ server.
  8. `lib/demo-store.ts`: cập nhật mock rate limit mặc định `10 đơn/phút` và hỗ trợ `p_rate_limit` + `note` trên `table_requests`.

## 5. Lỗi / hạn chế còn tồn đọng ở Frontend
1. **Chưa smoke-test trên Supabase thật** (đang chờ `.env.local` Supabase dev ở Bước 2).
2. **Âm báo đơn mới trên tablet/iOS Safari**: cần nhân viên chạm màn hình hoặc bấm nút **"Âm báo: Bật"** 1 lần để trình duyệt mở khóa `AudioContext`.
3. **Upload ảnh lên Supabase Storage**: `/admin/menu` hiện dùng nhập `image_url` hoặc chọn bộ ảnh mẫu `/images/*.jpg`.
4. **Sửa nhanh `item_options` inline**: `/admin/menu` hiện hỗ trợ xem, thêm mới và xóa tùy chọn (`POST/DELETE`); chưa có form sửa inline `PATCH`.
5. **Chế độ `DEV MOCK`**: dữ liệu nằm trong bộ nhớ client theo tab nên order tạo ở `/b/[token]` không tự xuất hiện ở `/admin/kitchen` khi mở ở tab khác (không xảy ra khi nối Supabase thật).

## 6. Ảnh chụp màn hình đã lưu (`screenshots/`)
- `screenshots/01-guest-menu-mobile.png` — Trang khách `/b/[token]` (mobile)
- `screenshots/02-guest-order-status-mobile.png` — Theo dõi trạng thái đơn + Gọi NV
- `screenshots/03-admin-login.png` — Trang đăng nhập admin & chặn truy cập trái phép
- `screenshots/04-admin-kitchen-kds.png` — Màn hình bếp KDS 3 cột ngang cho tablet
- `screenshots/05-admin-menu-crud.png` — Quản lý thực đơn & bật/tắt hết hàng
- `screenshots/06-admin-tables-qr.png` — Quản lý bàn, xoay token & tải/in QR khổ A4

## 7. Kết quả kiểm thử Vòng 4 (Phiên bàn, Idempotency, Hủy đơn, Hóa đơn, Tạm ngừng nhận order, Báo cáo ngày)
- **Kiểm tra tĩnh & Build**:
  - `npx tsc --noEmit`: **0 lỗi**.
  - `npm test`: **26/26 unit test passed** (gồm 7 test Vòng 4).
  - `npm run build`: **thành công** (25 route/page biên dịch sạch).
- **Kiểm thử luồng đầu cuối bằng tay trên Supabase dev thật (`NEXT_PUBLIC_USE_MOCK=false`, `http://localhost:3008`)**:
  1. **Trạng thái bàn chưa mở (`/b/[token]`)**: ĐẠT — hiển thị banner `"Bàn chưa được mở"`, vẫn xem đầy đủ 5 nhóm / 15 món, bấm `"Gọi nhân viên mở bàn"` gửi `POST /api/table-requests` (`201`) thành công.
  2. **Mở bàn tại `/admin/tables`**: ĐẠT — hiển thị badge `"Đang đóng"` / `"Đang mở"` cho 15 bàn; bấm `"Mở bàn"` ở Bàn 01 (`POST /api/admin/tables/:id/open` `201`) cập nhật badge sang `"Đang mở"` và bộ đếm `1/15 bàn đang mở`.
  3. **Gửi order kèm `Idempotency-Key`, khách tự hủy đơn `new`, xem Hóa đơn (`/b/[token]` & `/b/[token]/bill`)**: ĐẠT — gửi đơn #1 (`201`) kèm `Idempotency-Key` tự sinh và khóa nút gửi khi đang xử lý; bấm `"Hủy đơn"` mở hộp xác nhận và hủy thành công (`POST /api/orders/:id/cancel` `200`, hiển thị `"Lý do hủy: Khách tự hủy"`); gửi đơn #2 (`220.000đ`), tab `"Hóa đơn"` và trang `/b/[token]/bill` hiển thị đúng các đợt hợp lệ (loại đơn đã hủy), tổng cộng dồn `220.000đ` và nút `"Yêu cầu thanh toán"`.
  4. **Công tắc tạm ngừng nhận order & Hủy đơn kèm lý do tại `/admin/kitchen`**: ĐẠT — bấm tắt nhận order chuyển sang `"Đang tạm ngừng nhận order"`, trang khách hiện thông báo `"Quán đang tạm ngừng nhận order"`, bật lại hoạt động bình thường; modal `"Hủy"` bắt buộc nhập lý do trước khi bật nút xác nhận; chuyển trạng thái `new → preparing → served → paid` thành công.
  5. **Báo cáo doanh thu ngày tại `/admin/reports`**: ĐẠT — mặc định ngày hiện tại theo múi giờ `Asia/Ho_Chi_Minh`, hiển thị đủ 4 thẻ KPI (Tổng doanh thu Paid, Đơn đã thanh toán, Tổng số đơn, Số đơn đã hủy), biểu đồ doanh thu theo giờ `0h–23h`, và Top 10 món bán chạy.
  6. **Đóng bàn tại `/admin/tables`**: ĐẠT — bấm `"Đóng bàn"` sau khi các đơn đã `paid`/`cancelled` đóng phiên thành công (`200`), badge quay về `"Đang đóng"`, hỗ trợ modal ép đóng kèm lý do khi còn đơn chưa thanh toán.
- **Sửa nhanh UI sau kiểm thử**:
  - Thu gọn padding/breakpoint thanh điều hướng trên `components/AdminGuard.tsx` để đủ 5 mục (`Tổng quan`, `Bếp`, `Thực đơn`, `Bàn & Mã QR`, `Báo cáo`) không bị khuất trên màn hình `1015px`/tablet.
- **Đổi thương hiệu & Hủy món theo cân**:
  - Đã gỡ toàn bộ UI/logic món bán theo cân, khôi phục bán theo món với giá cố định.
  - Đổi tên thương hiệu toàn hệ thống sang **"Sáng Ốc"** (`app/layout.tsx`, `lib/shop-config.ts`, `app/page.tsx`, `/b/[token]`, `/admin/login`, `/admin/tables` in QR A4, `README.md`, `FRONTEND_NOTES.md`).

## 8. Kết quả kiểm thử Vòng 5 (Bill thanh toán, VietQR EMVCo/NAPAS 247, In khổ 80mm, Cài đặt ngân hàng)
- **Kiểm tra tĩnh & Build**:
  - `npx tsc --noEmit`: **0 lỗi**.
  - `npm test`: **35/35 unit test passed** (gồm 9 test VietQR CRC16/NAPAS 247 & Bills) + **12/12 integration + RLS test trên Supabase thật passed**.
  - `npm run build`: **thành công** (28 route/page, gồm `/admin/settings` và `/admin/bills/[id]/print`).
- **Kiểm thử luồng đầu cuối trên Supabase dev thật (`NEXT_PUBLIC_USE_MOCK=false`, `http://localhost:3010`)**:
  1. **Đăng nhập `ADMIN` & Cài đặt ngân hàng (`/admin/settings`)**: ĐẠT — đăng nhập bằng `ADMIN` thành công, lưu Vietcombank (`970436`), STK, tên chủ TK, tiền tố `SANGOC`, phí dịch vụ `5%` qua `PATCH /api/admin/settings`.
  2. **Trạng thái chưa chốt bill (`/b/[token]`)**: ĐẠT — hiển thị đủ 4 nhóm menu (`Ốc`, `Món nướng`, `Món lẩu`, `Khác`), đặt 2× `Ốc hương xào bơ tỏi` (`240.000đ`), tab Hóa đơn hiện `"Nhân viên sẽ mang hóa đơn đến bàn"` khi chưa chốt bill.
  3. **Chốt bill kèm giảm giá & phí dịch vụ (`/admin/tables`)**: ĐẠT — nhập giảm giá `20.000đ` (`Khách quen`), xem trước khớp chính xác (`Tạm tính 240.000đ`, `Giảm giá -20.000đ`, `Phí dịch vụ 5% +11.000đ`, `TỔNG 231.000đ`), tạo `Bill #0001` kèm VietQR preview và 3 nút thao tác (`In bill 80mm`, `Đã TT Tiền mặt / Chuyển khoản`, `Hủy bill`).
  4. **Hóa đơn & VietQR phía khách (`/b/[token]/bill`)**: ĐẠT — hiển thị đầy đủ món, giảm giá, phí dịch vụ, `TỔNG CỘNG 231.000đ`, ảnh mã VietQR lớn, tên ngân hàng, số tài khoản + nút `"Sao chép"`, nội dung CK `SANGOC B01 0001`.
  5. **Trang in nhiệt khổ 80mm (`/admin/bills/[id]/print`) & Thanh toán**: ĐẠT — CSS `@page { size: 80mm auto; margin: 0; }`, hiển thị đầu trang `"Sáng Ốc"`, bàn, mã bill, bảng món, tạm tính/giảm giá/phí dịch vụ/TỔNG, QR rộng `50mm`, `"Quét mã để chuyển khoản"`, lời cảm ơn, nút `"In bill (80mm)"`; bấm `"Đã TT (Chuyển khoản)"` chuyển trạng thái bill + order sang `paid` và tự đóng phiên bàn.
  6. **Báo cáo ngày tách Tiền mặt / Chuyển khoản (`/admin/reports`)**: ĐẠT — hiển thị `Tổng doanh thu (Bill Paid): 231.000đ` và `TM: 0đ (0)` / `CK: 231.000đ (1)`; đã xóa sạch thông tin ngân hàng thử nghiệm sau khi kiểm thử.

## 9. Kết quả kiểm thử cơ chế Tự mở phiên bàn (`pending | active | closed`)
- **Kiểm tra tĩnh & Test**:
  - `npx tsc --noEmit`: **0 lỗi**.
  - `npm test` (với `SUPABASE_TEST_ALLOW=true` trên Supabase dev): **52/52 passed, 0 skipped** (gồm test race 2 khách gửi cùng lúc, giới hạn món khi `pending`, chặn đơn thứ 2, nhận đơn kích hoạt `active`, `reject` hủy đơn & đóng phiên, tự hết hạn phiên lười theo `session_idle_hours`, RLS cô lập phiên cũ, và chế độ thủ công khi `auto_open_enabled = false`).
  - `npm run build`: **thành công** (28 route/page).
- **Kiểm thử luồng đầu cuối live (`NEXT_PUBLIC_USE_MOCK=false`, `http://localhost:3011`)**:
  1. Quét `/b/[token]` khi bàn đang đóng và `auto_open_enabled = true`: vào thẳng menu (không hiện màn hình chặn `"Bàn chưa được mở"`).
  2. Gửi order đầu tiên (`201`): tự tạo phiên `pending` và hiển thị banner `"Đang chờ nhân viên xác nhận bàn"`.
  3. Gửi order thứ hai khi còn `pending`: bị chặn (`409`) với thông báo từ server `"Bàn đang chờ nhân viên xác nhận, chưa thể gửi thêm order."`.
  4. Màn hình bếp `/admin/kitchen`: nhận cờ `is_new_table = true`, hiển thị nhãn nổi bật **`BÀN MỚI`**, phát âm báo riêng (`playNewTableChime`), có nút **"Từ chối"** với lý do chọn nhanh (`Bàn không có khách`, `Order nhầm`, `Khác`). Bấm **"Nhận làm"** chuyển phiên sang `active` trong cùng transaction; banner chờ trên trang khách tự ẩn qua Realtime.
  5. Gửi thêm order thứ hai khi phiên `active` (`201`), phục vụ → chốt bill → thanh toán tiền mặt → phiên đóng `closed` → quét lại `/b/[token]` bắt đầu phiên mới sạch (`0` đơn cũ).
  6. `/admin/tables` hiển thị 3 màu trạng thái (`Chờ xác nhận` màu vàng, `Đang phục vụ` màu xanh, `Đang đóng` màu xám) kèm nút mở/đóng bàn thủ công; `/admin/settings` có công tắc `auto_open_enabled`, `session_idle_hours` và `pending_max_items`.
