# FRONTEND_NOTES.md — Rà soát checklist, tích hợp & tồn đọng

## 1. Kết quả tự rà soát Checklist (Bước 1)

| Hạng mục kiểm tra | Trạng thái | Chi tiết rà soát |
|---|---|---|
| Trang khách dùng được trên màn hình **360px**, nút bấm to, không cuộn ngang | **Đạt** | Đã kiểm tra ở viewport `360×800`: không có thanh cuộn ngang (`html`/`body` vừa khít khung nhìn), nút `Gọi NV` & `Thanh toán` cao `44px`, nút `+ Thêm` cao `40px`. Đã sửa lỗi nút `+ Thêm` tràn ~15px mép thẻ món ở `MenuCard.tsx` (thu ảnh về `96×96` trên 360px, thêm `overflow-hidden`). |
| Có đủ trạng thái: đang tải, lỗi mạng, món hết hàng, token bàn sai, giỏ trống | **Đạt** | Đã có đầy đủ: màn hình loading khởi tạo, banner lỗi mạng kèm nút **Thử lại**, badge **Tạm hết** + chặn bấm thêm + báo lỗi 400 nếu món hết hàng lúc gửi đơn, màn hình **Mã bàn không hợp lệ** (`401`), trạng thái **Giỏ hàng đang trống** trong `CartSheet`, và lỗi quá nhiều đơn (`429`). |
| Mọi trang `/admin` chuyển về đăng nhập nếu chưa đăng nhập hoặc không có role `admin` | **Đạt** | `app/admin/layout.tsx` bọc `AdminGuard` kiểm tra `app_metadata.role === 'admin'`. Đã xác minh trực tiếp khi chưa đăng nhập: `/admin/kitchen`, `/admin/menu`, `/admin/tables` đều chuyển hướng về `/admin/login?next=...` và không render nội dung bảo vệ. |
| Khóa `service_role` không xuất hiện trong code client (`app`, `components`, `lib` phía client) | **Đạt** | Đã quét đệ quy toàn bộ `*.ts`/`*.tsx` trong `app/`, `components/`, `lib/`: `SUPABASE_SERVICE_ROLE_KEY` chỉ xuất hiện duy nhất tại `lib/supabase/server.ts:5` (file server-only của Codex, không được import ở client). |
| Mock tắt khi `NEXT_PUBLIC_USE_MOCK` không đặt (và tuyệt đối không chạy ở production) | **Đạt** | `isMockEnabled()` tại `lib/api-client.ts` chỉ trả `true` khi `process.env.NODE_ENV !== 'production' && process.env.NEXT_PUBLIC_USE_MOCK === 'true'`. Mặc định tắt; khi tắt, mọi lỗi API hiển thị lỗi thật bằng tiếng Việt. |

## 2. Kết quả kiểm thử luồng đầu cuối (Bước 2 — Chờ Supabase dev)
- **Trạng thái**: **Chờ môi trường Supabase dev** (`NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`).
- **Đã chuẩn bị sẵn trên frontend**:
  - Đã bổ sung khu vực **Chờ thanh toán (`served`)** kèm nút **Đã thanh toán (`paid`)** ngay trên `/admin/kitchen` (đã xác minh chuyển `preparing → served → paid` thành công trên local mock).
  - Ngay khi PM/Backend báo Supabase dev sẵn sàng và cung cấp `.env.local`, sẽ tắt `NEXT_PUBLIC_USE_MOCK`, chạy lại trọn vẹn luồng đầu cuối: `/b/{token}` → thêm 3 món có tùy chọn → gửi order → bếp thấy realtime + âm báo → `preparing` → `served` → khách thấy cập nhật → `Gọi nhân viên` → bếp đóng (`Xong`) → `Yêu cầu thanh toán` → admin chuyển `paid`, và ghi kết quả từng bước vào mục này.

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
