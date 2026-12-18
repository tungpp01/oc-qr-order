import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const initial = readFileSync('supabase/migrations/20261216000000_initial_schema.sql', 'utf8');
const hardening = readFileSync('supabase/migrations/20261218000000_hardening_admin_requests.sql', 'utf8');

describe('database security contract', () => {
  it('snapshots server-side prices and refuses missing/unavailable menu items', () => {
    expect(hardening).toContain('unit_price');
    expect(hardening).toContain('select price into base_price from public.menu_items where id = selected_item and is_available');
    expect(hardening).toContain('menu item is unavailable or does not exist');
  });
  it('requires random table tokens of at least 16 characters', () => {
    expect(initial).toContain('default gen_random_uuid()');
    expect(hardening).toContain('tables_token_has_16_random_characters');
    expect(hardening).toContain("length(replace(token::text, '-', '')) >= 16");
  });
  it('uses an advisory lock for the database rate limit', () => {
    expect(hardening).toContain('pg_advisory_xact_lock');
    expect(hardening).toContain("interval '1 minute') >= 5");
  });
  it('restricts the configurable rate-limit RPC to service_role', () => {
    const configurable = readFileSync('supabase/migrations/20261218000001_configurable_order_rate_and_qr.sql', 'utf8');
    expect(configurable).toContain('p_rate_limit integer');
    expect(configurable).toContain('grant execute on function public.create_order(jsonb, integer) to service_role');
  });
  it('allows a guest to read only orders attached to its token', () => {
    expect(initial).toContain('guest reads own orders');
    expect(initial).toContain('public.token_owns_table(table_id)');
  });
  it('enforces the admin-only valid order transition graph', () => {
    expect(initial).toContain("old.status = 'new' and new.status in ('preparing', 'cancelled')");
    expect(initial).toContain("old.status = 'preparing' and new.status in ('served', 'cancelled')");
    expect(initial).toContain("old.status = 'served' and new.status = 'paid'");
    expect(initial).toContain('admin updates order status');
  });
});
