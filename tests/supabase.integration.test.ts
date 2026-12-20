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
let createdSessionIds: string[] = [];
let createdTableIds: string[] = [];
let createdRequestIds: string[] = [];

function tableClient(token: string, key = serviceKey!) {
  return createClient(url!, key, { global: { headers: { 'x-table-token': token } } });
}

async function openSession(tableId: string) {
  const { data, error } = await service.rpc('open_table_session', { p_table_id: tableId });
  if (error) throw error;
  if (data?.id && !createdSessionIds.includes(data.id)) createdSessionIds.push(data.id);
  return data;
}

async function createOrder(
  token: string,
  items: Array<{ menuItemId: string; quantity: number; price?: number }> = [{ menuItemId: itemId, quantity: 1 }],
  idempotencyKey?: string
) {
  const args: Record<string, unknown> = { p_items: items, p_rate_limit: 10 };
  if (idempotencyKey) args.p_idempotency_key = idempotencyKey;
  const { data, error } = await tableClient(token).rpc('create_order', args);
  if (data?.id && !createdOrderIds.includes(data.id)) createdOrderIds.push(data.id);
  return { data, error };
}

run('Supabase integration', () => {
  beforeAll(async () => {
    service = createClient(url!, serviceKey!);
    await service.from('settings').update({ ordering_enabled: true }).eq('id', 1);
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
    await openSession(firstTable.id);
    await openSession(secondTable.id);
  });

  afterAll(async () => {
    if (!service) return;
    await service.from('settings').update({ ordering_enabled: true }).eq('id', 1);
    if (createdOrderIds.length) await service.from('order_items').delete().in('order_id', createdOrderIds);
    if (createdOrderIds.length) await service.from('orders').delete().in('id', createdOrderIds);
    if (createdSessionIds.length) await service.from('table_sessions').delete().in('id', createdSessionIds);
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
  it('prevents an anon guest from reading another table order or session', async () => {
    const { data } = await createOrder(firstTable.token);
    const { data: hiddenOrder, error: orderErr } = await tableClient(secondTable.token, anonKey).from('orders').select('id').eq('id', data.id);
    expect(orderErr).toBeNull(); expect(hiddenOrder).toEqual([]);
    const { data: hiddenSession, error: sessErr } = await tableClient(secondTable.token, anonKey).from('table_sessions').select('id').eq('table_id', firstTable.id);
    expect(sessErr).toBeNull(); expect(hiddenSession).toEqual([]);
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
  it('deduplicates orders using Idempotency-Key within the same session', async () => {
    const key = crypto.randomUUID();
    const first = await createOrder(firstTable.token, [{ menuItemId: itemId, quantity: 1 }], key);
    const second = await createOrder(firstTable.token, [{ menuItemId: itemId, quantity: 1 }], key);
    expect(first.error).toBeNull();
    expect(second.error).toBeNull();
    expect(second.data.id).toBe(first.data.id);
  });
  it('isolates old closed session orders from guests in a new session (RLS)', async () => {
    const { data: isoTable, error: tErr } = await service.from('tables').insert({ table_number: 930000 + (Date.now() % 10000) }).select().single();
    if (tErr) throw tErr;
    createdTableIds.push(isoTable.id);
    await openSession(isoTable.id);
    const { data: oldOrder, error: oErr } = await createOrder(isoTable.token, [{ menuItemId: itemId, quantity: 1 }]);
    expect(oErr).toBeNull();

    // Closing with open order fails unless forced with reason
    const { error: blockedClose } = await service.rpc('close_table_session', { p_table_id: isoTable.id, p_force: false, p_reason: '' });
    expect(blockedClose?.message).toContain('cannot close table with open orders');

    // Force close with reason succeeds
    const { error: forceCloseErr } = await service.rpc('close_table_session', { p_table_id: isoTable.id, p_force: true, p_reason: 'Đổi ca test' });
    expect(forceCloseErr).toBeNull();

    // Closed table rejects new orders
    const { error: closedOrderErr } = await createOrder(isoTable.token, [{ menuItemId: itemId, quantity: 1 }]);
    expect(closedOrderErr?.message).toContain('table session is not open');

    // Re-open a brand new session on the same table -> guest MUST NOT see oldOrder
    await openSession(isoTable.id);
    const { data: visibleOrders, error: visErr } = await tableClient(isoTable.token, anonKey).from('orders').select('id');
    expect(visErr).toBeNull();
    expect((visibleOrders ?? []).some((o: { id: string }) => o.id === oldOrder.id)).toBe(false);
  });
  it('rejects the eleventh order in one minute for a table', async () => {
    const { data: rateTable, error: tableError } = await service.from('tables').insert({ table_number: 920000 + (Date.now() % 10000) }).select().single();
    if (tableError) throw tableError;
    createdTableIds.push(rateTable.id);
    await openSession(rateTable.id);
    for (let index = 0; index < 10; index += 1) expect((await createOrder(rateTable.token)).error).toBeNull();
    expect((await createOrder(rateTable.token)).error?.message).toContain('rate limit exceeded');
  });
  it('handles weight-based items: rounding to 1000 VND, step_g validation, actual weighing, paid guard, and anon RPC block', async () => {
    const { data: wTable, error: wtErr } = await service
      .from('tables')
      .insert({ table_number: 940000 + (Date.now() % 10000) })
      .select()
      .single();
    if (wtErr) throw wtErr;
    createdTableIds.push(wTable.id);
    await openSession(wTable.id);

    // Create a weight item with price_per_kg = 355,000, min_weight_g = 200, step_g = 100 + fixed option 15,000
    const { data: weightItem, error: wiErr } = await service
      .from('menu_items')
      .insert({
        category_id: categoryId,
        name: `integration-weight-${Date.now()}`,
        description: '',
        price: 35500,
        sale_unit: 'weight',
        price_per_kg: 355000,
        min_weight_g: 200,
        step_g: 100,
        is_available: true,
      })
      .select()
      .single();
    if (wiErr) throw wiErr;

    const { data: opt, error: optErr } = await service
      .from('item_options')
      .insert({ menu_item_id: weightItem.id, name: 'Sốt trứng muối', option_group: 'sauce', price_delta: 15000 })
      .select()
      .single();
    if (optErr) throw optErr;

    // 1) Reject weight_g < min_weight_g (100 < 200)
    const { error: minErr } = await tableClient(wTable.token).rpc('create_order', {
      p_items: [{ menuItemId: weightItem.id, weight_g: 100, selectedOptionIds: [] }],
      p_rate_limit: 10,
    });
    expect(minErr?.message).toContain('at least 200g');

    // 2) Reject weight_g not a multiple of step_g (250 % 100 != 0)
    const { error: stepErr } = await tableClient(wTable.token).rpc('create_order', {
      p_items: [{ menuItemId: weightItem.id, weight_g: 250, selectedOptionIds: [] }],
      p_rate_limit: 10,
    });
    expect(stepErr?.message).toContain('multiple of 100g');

    // 3) Valid order: 300g @ 355,000/kg = 106,500 -> rounded to 107,000 + 15,000 option = 122,000
    const { data: wOrder, error: wOrderErr } = await tableClient(wTable.token).rpc('create_order', {
      p_items: [{ menuItemId: weightItem.id, weight_g: 300, selectedOptionIds: [opt.id] }],
      p_rate_limit: 10,
    });
    expect(wOrderErr).toBeNull();
    if (wOrder?.id) createdOrderIds.push(wOrder.id);
    expect(wOrder.total_amount).toBe(122000);

    const { data: oiRows } = await service
      .from('order_items')
      .select('id,ordered_weight_g,actual_weight_g,is_estimated,unit_price,options_price,line_total')
      .eq('order_id', wOrder.id);
    expect(oiRows?.[0]).toMatchObject({
      ordered_weight_g: 300,
      actual_weight_g: null,
      is_estimated: true,
      unit_price: 355000,
      options_price: 15000,
      line_total: 122000,
    });
    const oiId = oiRows![0].id;

    // 4) Anon guest MUST NOT be able to call set_order_item_actual_weight
    const { error: anonWeighErr } = await tableClient(wTable.token, anonKey).rpc('set_order_item_actual_weight', {
      p_order_item_id: oiId,
      p_actual_weight_g: 250,
    });
    expect(anonWeighErr).not.toBeNull();

    // 5) Transition new -> preparing -> served, then paid MUST BE BLOCKED while unweighed
    expect((await service.from('orders').update({ status: 'preparing' }).eq('id', wOrder.id)).error).toBeNull();
    expect((await service.from('orders').update({ status: 'served' }).eq('id', wOrder.id)).error).toBeNull();
    const { error: blockedPaidErr } = await service.from('orders').update({ status: 'paid' }).eq('id', wOrder.id);
    expect(blockedPaidErr?.message).toContain('not weighed');

    // 6) Admin enters actual_weight_g = 340g: 355,000 * 340 / 1000 = 120,700 -> rounded to 121,000 + 15,000 = 136,000
    const { data: weighed, error: weighErr } = await service.rpc('set_order_item_actual_weight', {
      p_order_item_id: oiId,
      p_actual_weight_g: 340,
    });
    expect(weighErr).toBeNull();
    expect(weighed.order_item.actual_weight_g).toBe(340);
    expect(weighed.order_item.is_estimated).toBe(false);
    expect(weighed.order_item.line_total).toBe(136000);
    expect(weighed.order.total_amount).toBe(136000);

    // 7) Now marking paid succeeds, and weighing AFTER paid is rejected
    expect((await service.from('orders').update({ status: 'paid' }).eq('id', wOrder.id)).error).toBeNull();
    const { error: afterPaidErr } = await service.rpc('set_order_item_actual_weight', {
      p_order_item_id: oiId,
      p_actual_weight_g: 400,
    });
    expect(afterPaidErr?.message).toContain('paid or cancelled');
  });
});
