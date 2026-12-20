# Sáng Ốc — QR Seafood Ordering App (Next.js App Router + Tailwind + Supabase)

Full-stack QR ordering web app for seafood restaurants: mobile-first guest ordering at `/b/[token]`, realtime order status tracking, admin master dashboard, kitchen KDS screen, menu CRUD, and A4 QR table printing.

## 1. Setup & Migrations

1. Create a Supabase project, then apply **all migrations in exact order** (via `supabase db reset` or Supabase SQL Editor):
   1. `supabase/migrations/20261216000000_initial_schema.sql` — core tables, RLS policies, order status transition trigger
   2. `supabase/migrations/20261218000000_hardening_admin_requests.sql` — server-side price snapshots (`total_amount`, `unit_price`, `options_price`, `line_total`), `table_requests`, `rotate_table_token`, Realtime publication
   3. `supabase/migrations/20261218000001_configurable_order_rate_and_qr.sql` — configurable `create_order(p_items, p_rate_limit)` restricted to `service_role`
   4. `supabase/migrations/20261218000002_table_lookup_and_request_note.sql` — `note` column (`<= 100` chars) on `table_requests`
   5. `supabase/migrations/20261218000003_grant_service_role.sql` — table & sequence grants for `service_role`
   6. `supabase/migrations/20261218000004_admin_reads_order_items.sql` — RLS policy allowing admins to read `order_items` for KDS/dashboard
2. Seed data:
   - **Development**: `supabase/seed-dev.sql` (sample tables, 4 categories, sample dishes, 1 sample session/order — no admin account or password)
   - **Production**: `supabase/seed-prod.sql` (15 tables with random UUID tokens, 4 categories, real menu items — no sample orders or credentials). See [docs/PRODUCTION.md](./docs/PRODUCTION.md) for the full production deployment checklist.
3. Copy `.env.example` to `.env.local`, fill in the environment variables below, then install dependencies and run tests:

```bash
npm install
npm test
```

## 2. Environment variables / Vercel

| Variable | Required | Scope / Notes |
|---|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | yes | Browser and server |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | yes | Browser and server |
| `SUPABASE_SERVICE_ROLE_KEY` | yes | **Server only** (Vercel Environment Variables; never prefix with `NEXT_PUBLIC_`) |
| `ORDER_RATE_LIMIT_PER_MINUTE` | no (default `10`) | Server only; integer `1`–`1000` |
| `BASE_URL` | yes for QR endpoint | Server only, e.g. `https://oc-qr-order.vercel.app` |
| `NEXT_PUBLIC_USE_MOCK` | no (default `false`) | Dev-only client mock toggle; strictly disabled when unset and **never** active in `NODE_ENV=production` |
| `NEXT_PUBLIC_SHOP_NAME` | no | Optional brand name override (default: `Sáng Ốc`) |

### Where `SUPABASE_SERVICE_ROLE_KEY` is used
- **`lib/supabase/server.ts`** (guarded with `import 'server-only'`): defines `createServiceRequestClient(request)`.
- **`app/api/orders/route.ts` (`POST /api/orders`)**: invokes `createServiceRequestClient(request).rpc('create_order', { p_items, p_rate_limit })` so the server-controlled rate limit RPC (granted exclusively to `service_role`) cannot be bypassed from the browser.
- **`tests/supabase.integration.test.ts`** (test-only via `SUPABASE_TEST_SERVICE_ROLE_KEY`): creates and cleans up isolated test rows during integration tests.
- All other guest and admin API routes use `createRequestClient(request)` with the anon key plus `x-table-token` or the admin's Supabase Auth JWT (`Authorization: Bearer <jwt>`). No client component imports `lib/supabase/server.ts`.

## 3. Frontend

Start the local development server:

```bash
npm run dev
```

- **Default (real Supabase)**: leave `NEXT_PUBLIC_USE_MOCK` unset or `false`. All API calls hit the real backend and display real server errors.
- **Optional local dev mock** (no Supabase required, dev only): set `NEXT_PUBLIC_USE_MOCK=true` in `.env.local` (or shell env). Automatically disabled in production builds (`NODE_ENV === 'production'`).

### Pages
- `/` — Landing page with quick links to the 15 seeded tables and admin portal.
- `/b/[token]` — Mobile-first guest ordering page (table lookup via `GET /api/tables/:token`, horizontal category tabs, dish cards, spice/option/note modal, sticky bottom cart bar, checkout confirmation, **Gọi NV** & **Thanh toán** with optional 100-char `note`).
- `/b/[token]/orders` — Guest realtime order status tracking (`new → preparing → served → paid` / `cancelled`) displaying server snapshot prices (`total_amount`, `unit_price`, `options_price`, `line_total`).
- `/admin/login` — Admin login via Supabase Auth (requires `app_metadata.role = "admin"`; all `/admin/*` pages redirect here when unauthenticated or lacking admin role).
- `/admin` — Master Admin Dashboard (today's revenue & active orders KPIs, live table status map with quick payment action, top-selling dishes, open table requests, recent orders table).
- `/admin/kitchen` — Tablet/landscape Kitchen Display System (KDS) with realtime updates, new-order chime, valid next-step status buttons, pending-payment (`served → paid`) list, and dedicated table-request column with **Xong**.
- `/admin/menu` — Full CRUD for categories, menu items, item options, images, and 1-click availability toggle.
- `/admin/tables` — Table list, create/delete table, rotate token (`POST /api/admin/tables/:tableId/token`), QR rendering from `GET /api/admin/tables/qr`, PNG card download, and **In tất cả QR (Khổ A4)** 3-column print layout.

## 4. Create the first admin

1. In Supabase Dashboard, open **Authentication → Users** and create the staff user's email/password account.
2. Open **SQL Editor** and run:

```sql
update auth.users
set raw_app_meta_data = coalesce(raw_app_meta_data, '{}'::jsonb) || '{"role":"admin"}'::jsonb
where email = 'admin@example.com';
```

3. Sign out and sign back in at `/admin/login` to obtain a JWT containing `app_metadata.role = "admin"`.

## 5. Tests

- **Unit & security contract tests**:
  ```bash
  npm test
  ```
- **Supabase integration tests (`tests/supabase.integration.test.ts`, 12 cases)**:
  Runs only when `SUPABASE_TEST_ALLOW=true` and all three dev test variables are provided (refuses to run in production or against `SUPABASE_PROD_URL`):
  ```powershell
  $env:SUPABASE_TEST_ALLOW = 'true'
  $env:SUPABASE_TEST_URL = 'https://your-dev-project.supabase.co'
  $env:SUPABASE_TEST_ANON_KEY = '...'
  $env:SUPABASE_TEST_SERVICE_ROLE_KEY = '...'
  npm test
  ```

See [API.md](./API.md) for the complete HTTP contract and [FRONTEND_NOTES.md](./FRONTEND_NOTES.md) for QA checklists and live E2E verification logs.
