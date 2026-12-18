import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';

const url = process.env.SUPABASE_TEST_URL;
const anonKey = process.env.SUPABASE_TEST_ANON_KEY;
const serviceKey = process.env.SUPABASE_TEST_SERVICE_ROLE_KEY;
const enabled = Boolean(url && anonKey && serviceKey);
const run = enabled ? describe : describe.skip;

type Table = { id: string; token: string };
let service: SupabaseClient;
let itemId: string;
let unavailableItemId: string;
let firstTable: Table;
let secondTable: Table;
let categoryId: string;
let createdOrderIds: string[] = [];
let createdTableIds: string[] = [];
let createdRequestIds: string[] = [];

function tableClient(token: string, key = serviceKey!) {
  return createClient(url!, key, { global: { headers: { 'x-table-token': token } } });
}

async function createOrder(token: string, items: Array<{ menuItemId: string; quantity: number; price?: number }> = [{ menuItemId: itemId, quantity: 1 }]) {
  const { data, error } = await tableClient(token).rpc('create_order', { p_items: items, p_rate_limit: 10 });
  if (data?.id) createdOrderIds.push(data.id);
  return { data, error };
}

run('Supabase integration', () => {
  beforeAll(async () => {
    service = createClient(url!, serviceKey!);
    const suffix = Date.now();
    const { data: category, error: categoryError } = await service.from('categories').insert({ name: `integration-${suffix}`, sort_order: 9999 }).select().single();
    if (categoryError) throw categoryError;
    categoryId = category.id;
    const { data: items, error: itemError } = await service.from('menu_items').insert([
      { category_id: categoryId, name: `integration-available-${suffix}`, description: '', price: 12345, is_available: true },
      { category_id: categoryId, name: `integration-unavailable-${suffix}`, description: '', price: 99999, is_available: false },
    ]).select();
    if (itemError) throw itemError;
    itemId = items[0].id; unavailableItemId = items[1].id;
    const { data: tables, error: tableError } = await service.from('tables').insert([
      { table_number: 900000 + (suffix % 10000) }, { table_number: 910000 + (suffix % 10000) },
    ]).select();
    if (tableError) throw tableError;
    firstTable = tables[0]; secondTable = tables[1]; createdTableIds.push(firstTable.id, secondTable.id);
  });

  afterAll(async () => {
    if (!service) return;
    if (createdOrderIds.length) await service.from('order_items').delete().in('order_id', createdOrderIds);
    if (createdOrderIds.length) await service.from('orders').delete().in('id', createdOrderIds);
    if (createdRequestIds.length) await service.from('table_requests').delete().in('id', createdRequestIds);
    if (createdTableIds.length) await service.from('tables').delete().in('id', createdTableIds);
    if (itemId && unavailableItemId) await service.from('menu_items').delete().in('id', [itemId, unavailableItemId]);
    if (categoryId) await service.from('categories').delete().eq('id', categoryId);
  });

  it('creates a valid order', async () => {
    const { data, error } = await createOrder(firstTable.token, [{ menuItemId: itemId, quantity: 2 }]);
    expect(error).toBeNull(); expect(data.total_amount).toBe(24690);
  });
  it('ignores a fake client price and calculates the server-side price', async () => {
    const { data, error } = await createOrder(firstTable.token, [{ menuItemId: itemId, quantity: 2, price: 1 }]);
    expect(error).toBeNull(); expect(data.total_amount).toBe(24690);
    const { data: line } = await service.from('order_items').select('unit_price,line_total').eq('order_id', data.id).single();
    expect(line).toMatchObject({ unit_price: 12345, line_total: 24690 });
  });
  it('rejects an unavailable item', async () => {
    expect((await createOrder(firstTable.token, [{ menuItemId: unavailableItemId, quantity: 1 }])).error?.message).toContain('unavailable or does not exist');
  });
  it('rejects an invalid table token', async () => {
    const { error } = await tableClient('20000000-0000-0000-0000-000000009999').rpc('create_order', { p_items: [{ menuItemId: itemId, quantity: 1 }], p_rate_limit: 10 });
    expect(error?.message).toContain('invalid table token');
  });
  it('prevents an anon guest from reading another table order', async () => {
    const { data } = await createOrder(firstTable.token);
    const { data: hidden, error } = await tableClient(secondTable.token, anonKey).from('orders').select('id').eq('id', data.id);
    expect(error).toBeNull(); expect(hidden).toEqual([]);
  });
  it('prevents an anon guest from reading another table request', async () => {
    const { data: request, error: requestError } = await service.from('table_requests').insert({ table_id: firstTable.id, type: 'call_staff' }).select().single();
    expect(requestError).toBeNull(); createdRequestIds.push(request.id);
    const { data: hidden, error } = await tableClient(secondTable.token, anonKey).from('table_requests').select('id').eq('id', request.id);
    expect(error).toBeNull(); expect(hidden).toEqual([]);
  });
  it('prevents a guest from invoking the create-order RPC with an anon key', async () => {
    const { error } = await tableClient(firstTable.token, anonKey).rpc('create_order', { p_items: [{ menuItemId: itemId, quantity: 1 }], p_rate_limit: 10 });
    expect(error).toBeTruthy();
  });
  it('rejects an unauthenticated status update and a skipped state transition', async () => {
    const { data } = await createOrder(firstTable.token);
    const { data: anonData, error: anonError } = await tableClient(firstTable.token, anonKey).from('orders').update({ status: 'preparing' }).eq('id', data.id).select();
    expect(anonError?.code === '42501' || (anonError === null && Array.isArray(anonData) && anonData.length === 0)).toBe(true);
    const { data: currentOrder } = await service.from('orders').select('status').eq('id', data.id).single();
    expect(currentOrder?.status).toBe('new');
    const { error: transitionError } = await service.from('orders').update({ status: 'served' }).eq('id', data.id);
    expect(transitionError?.message).toContain('invalid order status transition');
  });
  it('rejects the eleventh order in one minute for a table', async () => {
    // Existing test orders use the same table; create a dedicated rate-limit table.
    const { data: rateTable, error: tableError } = await service.from('tables').insert({ table_number: 920000 + (Date.now() % 10000) }).select().single();
    if (tableError) throw tableError;
    createdTableIds.push(rateTable.id);
    for (let index = 0; index < 10; index += 1) expect((await createOrder(rateTable.token)).error).toBeNull();
    expect((await createOrder(rateTable.token)).error?.message).toContain('rate limit exceeded');
  });
});
