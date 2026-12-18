# QR seafood ordering backend

1. Create a Supabase project, then run `supabase db reset` (or apply `supabase/migrations/20261216000000_initial_schema.sql` and `supabase/seed.sql`).
2. Set the environment variables below in `.env.local` (and in Vercel), then run `npm install` and `npm test`.
3. Install packages with `npm install`, then run tests with `npm test`.

Guest routes require the QR token as `x-table-token`. Admin requests require a Supabase JWT in `Authorization`; set the user's `app_metadata.role` to `admin`. The database enforces the sequence `new → preparing → served → paid`, with cancellation allowed from `new` or `preparing`.

## Environment variables / Vercel

| Variable | Required | Where it is safe |
|---|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | yes | Browser and server |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | yes | Browser and server |
| `SUPABASE_SERVICE_ROLE_KEY` | yes | **Server only** (Vercel Environment Variables; never prefix with `NEXT_PUBLIC_`) |
| `ORDER_RATE_LIMIT_PER_MINUTE` | no, defaults to `10` | Server only; integer `1`–`1000` |
| `BASE_URL` | yes for QR endpoint | Server only, e.g. `https://order.example.com` |

`SUPABASE_SERVICE_ROLE_KEY` is used only by `app/api/orders/route.ts` through the server-only helper in `lib/supabase/server.ts`. It is not named with `NEXT_PUBLIC_`, and no client component imports that helper.

## Create the first admin

1. In Supabase Dashboard, open **Authentication → Users** and create the staff user's email/password account.
2. Open **SQL Editor** and run the statement below, replacing the email. This writes `app_metadata`, which a browser cannot edit through normal user metadata APIs.

```sql
update auth.users
set raw_app_meta_data = coalesce(raw_app_meta_data, '{}'::jsonb) || '{"role":"admin"}'::jsonb
where email = 'admin@example.com';
```

3. Sign out and sign back in to obtain a JWT containing `app_metadata.role = admin`.

## Supabase integration tests

Apply migrations and seed to a local or development Supabase project, then provide these test-only variables before running `npm test`:

```powershell
$env:SUPABASE_TEST_URL = 'https://your-project.supabase.co'
$env:SUPABASE_TEST_ANON_KEY = '...'
$env:SUPABASE_TEST_SERVICE_ROLE_KEY = '...'
npm test
```

`tests/supabase.integration.test.ts` runs only when all three variables are present. It creates and removes isolated test rows, and covers valid/fake-price orders, unavailable/nonexistent items, invalid tokens, cross-table RLS, unauthenticated status updates, invalid transitions, and the 10/minute limit.

Routes include `GET /api/menu`, `POST /api/orders`, `GET /api/orders/status`, `PATCH /api/orders/:orderId/status`, table requests, admin CRUD, kitchen orders, and `GET /api/admin/tables/qr`.
