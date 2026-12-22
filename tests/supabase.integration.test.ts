import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';

const normalizeUrl = (u?: string) => (u ?? '').trim().replace(/\/+$/, '').toLowerCase();

const url = process.env.SUPABASE_TEST_URL;
const anonKey = process.env.SUPABASE_TEST_ANON_KEY;
const serviceKey = process.env.SUPABASE_TEST_SERVICE_ROLE_KEY;
const allowIntegration = process.env.SUPABASE_TEST_ALLOW === 'true';

const isProductionRuntime =
  process.env.NODE_ENV === 'production' ||
  process.env.VERCEL_ENV === 'production' ||
  process.env.NEXT_PUBLIC_APP_ENV === 'production';

if (allowIntegration && url) {
  const testNorm = normalizeUrl(url);
  const prodNorm = normalizeUrl(process.env.SUPABASE_PROD_URL);
  const publicNorm = normalizeUrl(process.env.NEXT_PUBLIC_SUPABASE_URL);

  if (isProductionRuntime) {
    throw new Error('Refusing to run Supabase integration tests in a production environment.');
  }
  if (prodNorm && testNorm === prodNorm) {
    throw new Error('Refusing to run integration tests: SUPABASE_TEST_URL matches SUPABASE_PROD_URL.');
  }
  if (publicNorm && testNorm === publicNorm && process.env.VERCEL_ENV === 'production') {
    throw new Error('Refusing to run integration tests against production NEXT_PUBLIC_SUPABASE_URL.');
  }
}

const enabled = Boolean(allowIntegration && url && anonKey && serviceKey);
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
let createdBillIds: string[] = [];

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
  it('handles Round 5 bills: unfinished guard, discount + service fee, RLS isolation, void, pay, and paid immutability', async () => {
    const { data: billTable, error: btErr } = await service
      .from('tables')
      .insert({ table_number: 950000 + (Date.now() % 10000) })
      .select()
      .single();
    if (btErr) throw btErr;
    createdTableIds.push(billTable.id);
    const sess = await openSession(billTable.id);

    // Save original service_fee_percent and set to 10% for calculation verification
    const { data: origSettings } = await service.from('settings').select('service_fee_percent').eq('id', 1).single();
    await service.from('settings').update({ service_fee_percent: 10 }).eq('id', 1);

    try {
      // Order 2x itemId (12,345 each -> subtotal = 24,690)
      const { data: ord, error: oErr } = await createOrder(billTable.token, [{ menuItemId: itemId, quantity: 2 }]);
      expect(oErr).toBeNull();

      // 1) Finalize blocked while order is still 'new'
      const { error: blockedErr } = await service.rpc('finalize_session_bill', {
        p_session_id: sess.id,
        p_discount_amount: 0,
        p_discount_reason: '',
        p_force: false,
        p_force_reason: '',
      });
      expect(blockedErr?.message).toContain('still new or preparing');

      // Advance order to 'served'
      expect((await service.from('orders').update({ status: 'preparing' }).eq('id', ord.id)).error).toBeNull();
      expect((await service.from('orders').update({ status: 'served' }).eq('id', ord.id)).error).toBeNull();

      // 2) Finalize with discount 4,690 -> discounted = 20,000, 10% fee = 2,000 -> total = 22,000
      const { data: bill1, error: b1Err } = await service.rpc('finalize_session_bill', {
        p_session_id: sess.id,
        p_discount_amount: 4690,
        p_discount_reason: 'Khách quen test',
        p_force: false,
        p_force_reason: '',
      });
      expect(b1Err).toBeNull();
      if (bill1?.id) createdBillIds.push(bill1.id);
      expect(bill1.subtotal).toBe(24690);
      expect(bill1.discount_amount).toBe(4690);
      expect(bill1.service_fee_percent).toBe(10);
      expect(bill1.service_fee_amount).toBe(2000);
      expect(bill1.total).toBe(22000);
      expect(bill1.bill_code).toMatch(/^\d{4}$/);

      // 3) New order blocked while open bill exists
      const { error: afterBillOrderErr } = await createOrder(billTable.token, [{ menuItemId: itemId, quantity: 1 }]);
      expect(afterBillOrderErr?.message).toContain('bill already finalized');

      // 4) RLS: guest at billTable reads own open bill; guest at secondTable CANNOT read it
      const { data: ownBills } = await tableClient(billTable.token, anonKey).from('bills').select('id,total');
      expect((ownBills ?? []).some((b: { id: string }) => b.id === bill1.id)).toBe(true);
      const { data: otherBills } = await tableClient(secondTable.token, anonKey).from('bills').select('id');
      expect((otherBills ?? []).some((b: { id: string }) => b.id === bill1.id)).toBe(false);

      // 5) Anon guest CANNOT call pay_bill or void_bill
      const { error: anonPayErr } = await tableClient(billTable.token, anonKey).rpc('pay_bill', {
        p_bill_id: bill1.id,
        p_method: 'cash',
      });
      expect(anonPayErr).not.toBeNull();

      // 6) Void bill1 with reason, then re-finalize bill2 and pay it
      const { data: voided, error: voidErr } = await service.rpc('void_bill', {
        p_bill_id: bill1.id,
        p_reason: 'Đổi giảm giá',
      });
      expect(voidErr).toBeNull();
      expect(voided.status).toBe('void');

      const { data: bill2, error: b2Err } = await service.rpc('finalize_session_bill', {
        p_session_id: sess.id,
        p_discount_amount: 0,
        p_discount_reason: '',
      });
      expect(b2Err).toBeNull();
      if (bill2?.id) createdBillIds.push(bill2.id);

      const { data: paidBill, error: payErr } = await service.rpc('pay_bill', {
        p_bill_id: bill2.id,
        p_method: 'transfer',
      });
      expect(payErr).toBeNull();
      expect(paidBill.status).toBe('paid');
      expect(paidBill.paid_method).toBe('transfer');

      // 7) Paid bill is immutable (cannot update or void)
      const { error: mutErr } = await service.from('bills').update({ discount_amount: 1000 }).eq('id', bill2.id);
      expect(mutErr?.message).toContain('cannot modify a paid or void bill');
    } finally {
      await service.from('settings').update({ service_fee_percent: origSettings?.service_fee_percent ?? 0 }).eq('id', 1);
      if (createdBillIds.length) {
        await service.from('bills').delete().in('id', createdBillIds);
      }
    }
  });
  it('handles auto-open sessions: lazy open, 2-guest race, pending limits, activate on preparing, reject, idle expiry, and manual mode', async () => {
    const { data: autoTable, error: atErr } = await service
      .from('tables')
      .insert({ table_number: 960000 + (Date.now() % 10000) })
      .select()
      .single();
    if (atErr) throw atErr;
    createdTableIds.push(autoTable.id);

    const { data: origSettings } = await service
      .from('settings')
      .select('auto_open_enabled,pending_max_items,session_idle_hours')
      .eq('id', 1)
      .single();

    await service
      .from('settings')
      .update({ auto_open_enabled: true, pending_max_items: 20, session_idle_hours: 4 })
      .eq('id', 1);

    try {
      // 1) Exceeding pending_max_items (21 > 20) is rejected and creates NO session
      const { error: tooManyErr } = await createOrder(autoTable.token, [{ menuItemId: itemId, quantity: 21 }]);
      expect(tooManyErr?.message).toContain('at most 20 items');
      const { data: noSess } = await service.from('table_sessions').select('id').eq('table_id', autoTable.id);
      expect(noSess ?? []).toHaveLength(0);

      // 2) Race: two concurrent guests submit first order at the same time -> only 1 pending session created, 1 succeeds, 1 blocked
      const [r1, r2] = await Promise.all([
        createOrder(autoTable.token, [{ menuItemId: itemId, quantity: 2 }]),
        createOrder(autoTable.token, [{ menuItemId: itemId, quantity: 1 }]),
      ]);
      const successes = [r1, r2].filter((r) => !r.error);
      const failures = [r1, r2].filter((r) => r.error);
      expect(successes).toHaveLength(1);
      expect(failures).toHaveLength(1);
      expect(failures[0].error?.message).toContain('pending staff confirmation');

      const { data: openSessions } = await service
        .from('table_sessions')
        .select('id,status')
        .eq('table_id', autoTable.id)
        .is('closed_at', null);
      expect(openSessions).toHaveLength(1);
      expect(openSessions![0].status).toBe('pending');
      const sess1Id = openSessions![0].id;
      createdSessionIds.push(sess1Id);

      // 3) Rejecting pending session cancels its order with reason and closes session
      const { data: rejectedSess, error: rejErr } = await service.rpc('reject_table_session', {
        p_session_id: sess1Id,
        p_reason: 'Bàn không có khách',
      });
      expect(rejErr).toBeNull();
      expect(rejectedSess.status).toBe('closed');
      const { data: cancelledOrd } = await service
        .from('orders')
        .select('status,cancel_reason')
        .eq('id', successes[0].data.id)
        .single();
      expect(cancelledOrd).toMatchObject({ status: 'cancelled', cancel_reason: 'Bàn không có khách' });

      // 4) Next order creates a fresh pending session; moving order new -> preparing atomically activates session
      const { data: ord2, error: o2Err } = await createOrder(autoTable.token, [{ menuItemId: itemId, quantity: 1 }]);
      expect(o2Err).toBeNull();
      createdSessionIds.push(ord2.session_id);

      expect((await service.from('orders').update({ status: 'preparing' }).eq('id', ord2.id)).error).toBeNull();
      const { data: activeSess } = await service
        .from('table_sessions')
        .select('status')
        .eq('id', ord2.session_id)
        .single();
      expect(activeSess?.status).toBe('active');

      // Now second order succeeds in active session
      const { data: ord3, error: o3Err } = await createOrder(autoTable.token, [{ menuItemId: itemId, quantity: 1 }]);
      expect(o3Err).toBeNull();

      // 5) Lazy idle expiration: settle orders -> backdate last_activity_at 5 hours ago -> next order expires old session & creates new one
      await service.from('orders').update({ status: 'served' }).eq('id', ord2.id);
      await service.from('orders').update({ status: 'paid' }).eq('id', ord2.id);
      await service.from('orders').update({ status: 'preparing' }).eq('id', ord3.id);
      await service.from('orders').update({ status: 'served' }).eq('id', ord3.id);
      await service.from('orders').update({ status: 'paid' }).eq('id', ord3.id);

      const fiveHoursAgo = new Date(Date.now() - 5 * 60 * 60 * 1000).toISOString();
      await service.from('table_sessions').update({ last_activity_at: fiveHoursAgo }).eq('id', ord2.session_id);

      const { data: ordNewSess, error: newSessErr } = await createOrder(autoTable.token, [{ menuItemId: itemId, quantity: 1 }]);
      expect(newSessErr).toBeNull();
      expect(ordNewSess.session_id).not.toBe(ord2.session_id);
      createdSessionIds.push(ordNewSess.session_id);

      const { data: expiredSess } = await service
        .from('table_sessions')
        .select('status,close_reason')
        .eq('id', ord2.session_id)
        .single();
      expect(expiredSess).toMatchObject({ status: 'closed', close_reason: 'auto_expired_idle' });

      // RLS: guest in new session cannot see old expired session's orders
      const { data: guestOrders } = await tableClient(autoTable.token, anonKey).from('orders').select('id');
      expect((guestOrders ?? []).some((o: { id: string }) => o.id === ord2.id)).toBe(false);

      // 6) Manual mode (auto_open_enabled = false): close session, then order MUST be rejected
      await service.rpc('reject_table_session', { p_session_id: ordNewSess.session_id, p_reason: 'Cleanup' });
      await service.from('settings').update({ auto_open_enabled: false }).eq('id', 1);
      const { error: manualErr } = await createOrder(autoTable.token, [{ menuItemId: itemId, quantity: 1 }]);
      expect(manualErr?.message).toContain('table session is not open');
    } finally {
      await service
        .from('settings')
        .update({
          auto_open_enabled: origSettings?.auto_open_enabled ?? true,
          pending_max_items: origSettings?.pending_max_items ?? 20,
          session_idle_hours: origSettings?.session_idle_hours ?? 4,
        })
        .eq('id', 1);
    }
  }, 20000);
});
