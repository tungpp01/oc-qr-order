# API contract — Sáng Ốc

All JSON endpoints return `{"error":"..."}` on failure. `401` means a missing/invalid credential, `400` an invalid payload or database rule, `403` an RLS-denied operation, `404` a missing resource, `409` a state conflict (closed table session, unpaid orders on close, non-new guest cancel), `429` the order rate limit, and `503` ordering temporarily disabled. Guest calls send `x-table-token: <UUID token>`; admin calls send `Authorization: Bearer <Supabase JWT>` for a user whose `app_metadata.role` is `admin`.

## Guest

| Method / path | Auth | Body / headers example | Success response example |
|---|---|---|---|
| `GET /api/menu` | none | — | `[{"id":"category-id","name":"Ốc hương","menu_items":[{"id":"item-id","price":120000,"is_available":true,"item_options":[]}]}]` |
| `GET /api/settings` | none | — | `{"ordering_enabled":true,"updated_at":"..."}` |
| `GET /api/tables/:token` | none; token is path parameter | — | `{"table_number":1,"is_open":true,"session_id":"session-id","opened_at":"...","ordering_enabled":true}` |
| `POST /api/orders` | table token + optional `Idempotency-Key: <UUID>` | `{"items":[{"menuItemId":"item-id","quantity":2,"selectedOptionIds":["option-id"],"note":"ít cay"}]}` | `201 {"id":"order-id","session_id":"session-id","status":"new","total_amount":240000}` |
| `GET /api/orders/status` | table token | — | `[{"id":"order-id","session_id":"session-id","status":"preparing","cancel_reason":"","total_amount":240000,"order_items":[{"unit_price":120000,"options_price":0,"line_total":240000}]}]` |
| `POST /api/orders/:orderId/cancel` | table token | — | `200 {"id":"order-id","status":"cancelled","cancel_reason":"Khách tự hủy"}` |
| `GET /api/orders/bill` | table token | — | `{"table_number":1,"is_open":true,"session_id":"session-id","opened_at":"...","orders":[...],"grand_total":240000}` |
| `POST /api/table-requests` | table token | `{"type":"call_staff","note":"Xin thêm đá"}` or `{"type":"request_payment"}` | `201 {"id":"request-id","type":"call_staff","note":"Xin thêm đá","status":"open"}` |

Rules:
- `POST /api/orders` accepts only item IDs, option IDs, quantity and note. Requires an open `table_sessions` row (`409` when closed) and `settings.ordering_enabled = true` (`503` when disabled). Reusing the same `Idempotency-Key` UUID within the same session returns the existing order without creating a duplicate.
- Guests can view menu and send `POST /api/table-requests` (`call_staff`) even when the table session is closed.
- Guest RLS on `orders` and `order_items` is scoped to the table's current open session: guests in a new session cannot read orders from previous closed sessions.
- `POST /api/orders/:orderId/cancel` only cancels orders still in `new` status (`409` otherwise).
- `GET /api/orders/bill` returns non-cancelled orders in the current open session and `grand_total` summed from server snapshot prices.

## Admin orders, kitchen, settings, reports, and table requests

| Method / path | Body/query example | Success response example |
|---|---|---|
| `PATCH /api/orders/:orderId/status` | `{"status":"preparing"}` or `{"status":"cancelled","cancel_reason":"Hết nguyên liệu"}` | `{"id":"order-id","status":"preparing","total_amount":240000}` |
| `GET /api/admin/orders?status=new,preparing` | optional comma-separated status filter | `[{"id":"order-id","session_id":"...","status":"new","cancel_reason":"","total_amount":240000,"tables":{"table_number":1},"order_items":[]}]` |
| `GET /api/admin/table-requests?status=open` | optional `open` or `done` | `[{"id":"request-id","status":"open","note":"...","tables":{"table_number":1}}]` |
| `PATCH /api/admin/table-requests/:requestId` | `{"status":"done"}` | `{"id":"request-id","status":"done","completed_at":"..."}` |
| `PATCH /api/admin/settings` | `{"ordering_enabled":false}` | `{"ordering_enabled":false,"updated_at":"..."}` |
| `GET /api/admin/reports/daily?date=YYYY-MM-DD` | optional `date` in `Asia/Ho_Chi_Minh` (defaults to today) | `{"date":"2026-12-20","timezone":"Asia/Ho_Chi_Minh","total_revenue":540000,"paid_order_count":3,"total_order_count":4,"cancelled_order_count":1,"top_items":[...],"hourly_revenue":[{"hour":0,"revenue":0,"order_count":0}]}` |

Every route in this section requires admin auth. Status changes are database-enforced: `new → preparing → served → paid`; cancellation is allowed only from `new` or `preparing` and **requires a non-empty `cancel_reason`**.

## Admin categories

| Method / path | Body example | Success response example |
|---|---|---|
| `GET /api/admin/categories` | — | `[{"id":"category-id","name":"Ốc hương","sort_order":1}]` |
| `POST /api/admin/categories` | `{"name":"Ốc mới","sort_order":6}` | `201 {"id":"category-id","name":"Ốc mới","sort_order":6}` |
| `PATCH /api/admin/categories/:categoryId` | `{"name":"Ốc đổi tên","sort_order":2}` | `{"id":"category-id","name":"Ốc đổi tên"}` |
| `DELETE /api/admin/categories/:categoryId` | — | `204` |

## Admin menu items and options

| Method / path | Body example | Success response example |
|---|---|---|
| `GET /api/admin/menu-items` | — | `[{"id":"item-id","name":"Ốc hương","is_available":true,"item_options":[]}]` |
| `POST /api/admin/menu-items` | `{"category_id":"category-id","name":"Ốc mới","description":"...","price":90000,"image_url":null,"is_available":true}` | `201 {"id":"item-id","price":90000}` |
| `PATCH /api/admin/menu-items/:itemId` | `{"price":95000,"is_available":false}` | `{"id":"item-id","is_available":false}` |
| `DELETE /api/admin/menu-items/:itemId` | — | `204` |
| `GET /api/admin/item-options` | — | `[{"id":"option-id","name":"Cay vừa","option_group":"spice"}]` |
| `POST /api/admin/item-options` | `{"menu_item_id":"item-id","name":"Cay vừa","option_group":"spice","price_delta":0}` | `201 {"id":"option-id"}` |
| `PATCH /api/admin/item-options/:optionId` | `{"price_delta":5000}` | `{"id":"option-id","price_delta":5000}` |
| `DELETE /api/admin/item-options/:optionId` | — | `204` |

## Admin tables & sessions

| Method / path | Body example | Success response example |
|---|---|---|
| `GET /api/admin/tables` | — | `[{"id":"table-id","table_number":1,"token":"UUID"}]` |
| `POST /api/admin/tables` | `{"table_number":16}` | `201 {"id":"table-id","table_number":16,"token":"UUID"}` |
| `PATCH /api/admin/tables/:tableId` | `{"table_number":17}` | `{"id":"table-id","table_number":17}` |
| `DELETE /api/admin/tables/:tableId` | — | `204` |
| `POST /api/admin/tables/:tableId/token` | `{}` | `{"id":"table-id","token":"new UUID"}` |
| `POST /api/admin/tables/:tableId/open` | `{}` | `201 {"id":"session-id","table_id":"table-id","opened_at":"...","closed_at":null}` |
| `POST /api/admin/tables/:tableId/close` | `{}` or `{"force":true,"reason":"Khách đổi bàn"}` | `200 {"id":"session-id","closed_at":"...","close_reason":"..."}` |
| `GET /api/admin/tables/qr` | — | `[{"id":"table-id","table_number":1,"token":"UUID","url":"https://order.example.com/b/UUID","is_open":true,"session_id":"...","opened_at":"..."}]` |

`POST /api/admin/tables/:tableId/close` returns `409` if the open session still has orders not in `paid`/`cancelled` unless `force: true` and a non-empty `reason` are provided.

## Round 5: Bills, VietQR, and Bank Settings

| Method / path | Auth | Body example | Success response example |
|---|---|---|---|
| `GET /api/bills/current` | table token (`x-table-token`) | — | `{"table_number":1,"bill":{"id":"...","bill_code":"0042","status":"open","total":240000,"items_snapshot":[...]},"vietqr":{"payload":"000201...","bank_bin":"970436","bank_name":"Vietcombank","bank_account_number":"...","bank_account_name":"...","amount":240000,"transfer_content":"SANGOC B01 0042"}}` (or `{"table_number":1,"bill":null,"vietqr":null}` when not finalized) |
| `GET /api/admin/settings` | admin | — | `{"ordering_enabled":true,"service_fee_percent":5,"bank_bin":"970436","bank_name":"Vietcombank","bank_account_number":"...","bank_account_name":"...","transfer_prefix":"SANGOC"}` |
| `PATCH /api/admin/settings` | admin | `{"service_fee_percent":5,"bank_bin":"970436","bank_account_number":"...","bank_account_name":"NGUYEN VAN A","transfer_prefix":"SANGOC"}` | `200 { ...settings }` |
| `POST /api/admin/sessions/:sessionId/bill` | admin | `{"discount_amount":20000,"discount_reason":"Khách quen","force":false,"force_reason":""}` | `201 {"id":"bill-id","bill_code":"0042","subtotal":240000,"discount_amount":20000,"service_fee_percent":5,"service_fee_amount":11000,"total":231000,"status":"open","vietqr":{...}}` |
| `GET /api/admin/bills?status=open` | admin | — | `[{"id":"bill-id","bill_code":"0042","status":"open","total":231000,"tables":{"table_number":1}}]` |
| `POST /api/admin/bills/:billId/pay` | admin | `{"method":"cash"}` or `{"method":"transfer"}` | `200 {"id":"bill-id","status":"paid","paid_method":"transfer","paid_at":"..."}` |
| `POST /api/admin/bills/:billId/void` | admin | `{"reason":"Nhập sai giảm giá"}` | `200 {"id":"bill-id","status":"void","void_reason":"Nhập sai giảm giá"}` |
| `GET /api/admin/bills/:billId/print-data` | admin | — | `{"shop_name":"Sáng Ốc","table_number":1,"bill_code":"0042","items":[...],"subtotal":240000,"discount_amount":20000,"service_fee_percent":5,"service_fee_amount":11000,"total":231000,"vietqr":{...}}` |

Rules:
- Finalizing a bill (`POST /api/admin/sessions/:sessionId/bill`) is blocked (`409`) while any order in the session is still `new` or `preparing`, unless `force: true` and a non-empty `force_reason` are provided. Once finalized (`status = 'open'`), `POST /api/orders` rejects new orders for that session (`409`).
- `POST /api/admin/bills/:billId/pay` atomically marks the bill `paid`, transitions active session orders to `paid`, and closes the table session. Paid or void bills are immutable at the database trigger level.
- VietQR payload is generated server-side following EMVCo / NAPAS 247 (`QRIBFTTA`) with CRC-16/CCITT-FALSE and ASCII transfer content `<= 25` characters (`<prefix> B<tableNo> <billCode>`).
- `GET /api/admin/reports/daily?date=YYYY-MM-DD` computes revenue from `paid` bills in `Asia/Ho_Chi_Minh`, returning `total_revenue`, `cash_revenue`, `transfer_revenue`, `paid_bill_count`, `cash_bill_count`, `transfer_bill_count`, `top_items`, and `hourly_revenue`.

## Auto-open table sessions (`pending` | `active` | `closed`)

- `table_sessions.status`: `"pending"` | `"active"` | `"closed"`.
- `settings` includes `auto_open_enabled` (default `true`), `pending_max_items` (default `20`), and `session_idle_hours` (default `4`).
- `GET /api/tables/:token` returns `session_status` (`"pending" | "active" | "closed"`), `auto_open_enabled`, `pending_max_items`, and `session_idle_hours` without creating a session.
- `POST /api/orders`:
  - When `auto_open_enabled = true` and the table has no non-closed session, atomically creates a `"pending"` session (protected by per-table advisory lock + unique open-session index) if total requested item quantity `<= pending_max_items`.
  - While the session is `"pending"`, at most 1 non-cancelled order is allowed; a second order returns `409` (`"Bàn đang chờ nhân viên xác nhận, chưa thể gửi thêm order."`).
  - When an `"active"` session has been idle longer than `session_idle_hours` with no `new`/`preparing`/`served` orders and no open bill, `POST /api/orders` lazily closes the stale session and opens a fresh `"pending"` session.
  - When `auto_open_enabled = false`, behaves in manual-open mode (`409` if no open session).
- `PATCH /api/orders/:orderId/status` (`new` -> `preparing`) atomically promotes a `"pending"` session to `"active"` in the same transaction.
- `POST /api/admin/sessions/:sessionId/reject` (admin only): body `{"reason":"Bàn không có khách"}` (required). Cancels active orders in that session with `cancel_reason = reason`, voids any open bill, and closes the session.
- `GET /api/admin/orders` includes `session_status` and `is_new_table` (`session_status === "pending"`) on each order.
- `GET /api/admin/tables/qr` includes `session_status` (`"pending" | "active" | "closed"`).
