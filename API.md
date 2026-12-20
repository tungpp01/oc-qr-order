# API contract

All JSON endpoints return `{"error":"..."}` on failure. `401` means a missing/invalid credential, `400` an invalid payload or database rule, `403` an RLS-denied operation, `404` a missing resource, and `429` the order rate limit. Guest calls send `x-table-token: <UUID token>`; admin calls send `Authorization: Bearer <Supabase JWT>` for a user whose `app_metadata.role` is `admin`.

## Guest

| Method / path | Auth | Body example | Success response example |
|---|---|---|---|
| `GET /api/menu` | none | — | `[{"id":"category-id","name":"Ốc hương","menu_items":[{"id":"item-id","price":120000,"is_available":true,"item_options":[]}]}]` |
| `GET /api/tables/:token` | none; token is path parameter | — | `{"table_number":1}` |
| `POST /api/orders` | table token | `{"items":[{"menuItemId":"item-id","quantity":2,"selectedOptionIds":["option-id"],"note":"ít cay"}]}` | `201 {"id":"order-id","status":"new","total_amount":240000}` |
| `GET /api/orders/status` | table token | — | `[{"id":"order-id","status":"preparing","order_items":[]}]` |
| `POST /api/table-requests` | table token | `{"type":"call_staff","note":"Xin thêm đá"}` or `{"type":"request_payment"}` | `201 {"id":"request-id","type":"call_staff","note":"Xin thêm đá","status":"open"}` |

Order creation accepts only item IDs, option IDs, quantity and note. The database reads all prices itself and rejects a nonexistent/unavailable item or an option from another item. It permits `ORDER_RATE_LIMIT_PER_MINUTE` creations per table/minute (default: `10`); this is server configuration, not a client parameter.

`GET /api/tables/:token` returns only the table number for a valid token and `404` for a missing or malformed token. `POST /api/table-requests` trims optional `note`; it must be a string no longer than 100 characters.

## Admin orders, kitchen, and table requests

| Method / path | Body/query example | Success response example |
|---|---|---|
| `PATCH /api/orders/:orderId/status` | `{"status":"preparing"}` | `{"id":"order-id","status":"preparing"}` |
| `GET /api/admin/orders?status=new,preparing` | optional comma-separated status filter | `[{"id":"order-id","status":"new","tables":{"table_number":1},"order_items":[]}]` |
| `GET /api/admin/table-requests?status=open` | optional `open` or `done` | `[{"id":"request-id","status":"open","tables":{"table_number":1}}]` |
| `PATCH /api/admin/table-requests/:requestId` | `{"status":"done"}` | `{"id":"request-id","status":"done","completed_at":"..."}` |

Every route in this section requires admin auth. Status changes are database-enforced: `new → preparing → served → paid`; cancellation is allowed only from `new` or `preparing`.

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

## Admin tables

| Method / path | Body example | Success response example |
|---|---|---|
| `GET /api/admin/tables` | — | `[{"id":"table-id","table_number":1,"token":"UUID"}]` |
| `POST /api/admin/tables` | `{"table_number":16}` | `201 {"id":"table-id","table_number":16,"token":"UUID"}` |
| `PATCH /api/admin/tables/:tableId` | `{"table_number":17}` | `{"id":"table-id","table_number":17}` |
| `DELETE /api/admin/tables/:tableId` | — | `204` |
| `POST /api/admin/tables/:tableId/token` | `{}` | `{"id":"table-id","token":"new UUID"}` |
| `GET /api/admin/tables/qr` | — | `[{"id":"table-id","table_number":1,"token":"UUID","url":"https://order.example.com/b/UUID"}]` |

Every admin endpoint above returns `401` without the admin JWT and may return `400` for validation, constraint, or foreign-key errors. Tables with dependent orders/requests cannot be deleted.

`GET /api/admin/tables/qr` requires the server-side `BASE_URL` environment variable and returns `500` when it is absent. The frontend uses each returned `url` to render the table QR code.
