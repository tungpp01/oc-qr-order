import { beforeEach, describe, expect, it, vi } from 'vitest';

const rpcFn = vi.fn();
const getUserFn = vi.fn();
const singleFn = vi.fn();
const maybeSingleFn = vi.fn();
const orderFn = vi.fn();
const lteFn = vi.fn(() => ({ order: orderFn }));
const gteFn = vi.fn(() => ({ lte: lteFn }));
const neqFn = vi.fn(() => ({ order: orderFn }));
const isFn = vi.fn(() => ({ maybeSingle: maybeSingleFn }));
const eqFn = vi.fn(() => ({
  select: () => ({ single: singleFn }),
  maybeSingle: maybeSingleFn,
  gte: gteFn,
}));
const updateFn = vi.fn(() => ({ eq: eqFn }));
const selectFn = vi.fn(() => ({
  maybeSingle: maybeSingleFn,
  is: isFn,
  eq: eqFn,
  neq: neqFn,
  gte: gteFn,
}));
const fromFn = vi.fn(() => ({
  select: selectFn,
  update: updateFn,
}));

vi.mock('server-only', () => ({}));
vi.mock('@supabase/supabase-js', () => ({
  createClient: vi.fn(() => ({
    rpc: rpcFn,
    from: fromFn,
    auth: { getUser: getUserFn },
  })),
}));

import { POST as createOrder } from '../app/api/orders/route';
import { POST as cancelGuestOrder } from '../app/api/orders/[orderId]/cancel/route';
import { PATCH as patchOrderStatus } from '../app/api/orders/[orderId]/status/route';
import { GET as getBill } from '../app/api/orders/bill/route';
import { POST as openTable } from '../app/api/admin/tables/[tableId]/open/route';
import { POST as closeTable } from '../app/api/admin/tables/[tableId]/close/route';
import { PATCH as patchSettings } from '../app/api/admin/settings/route';
import { GET as getDailyReport } from '../app/api/admin/reports/daily/route';

const validToken = '20000000-0000-0000-0000-000000000001';
const validOrderId = '60000000-0000-0000-0000-000000000001';
const validTableId = '10000000-0000-0000-0000-000000000001';
const validKey = '90000000-0000-0000-0000-000000000001';

describe('Round 4 APIs', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('passes Idempotency-Key to create_order and maps disabled/closed errors', async () => {
    rpcFn.mockResolvedValueOnce({ data: { id: validOrderId, status: 'new', total_amount: 120000 }, error: null });
    const okRes = await createOrder(
      new Request('http://localhost/api/orders', {
        method: 'POST',
        headers: { 'x-table-token': validToken, 'Idempotency-Key': validKey },
        body: JSON.stringify({ items: [{ menuItemId: 'item-1', quantity: 1 }] }),
      })
    );
    expect(okRes.status).toBe(201);
    expect(rpcFn).toHaveBeenCalledWith('create_order', {
      p_items: [{ menuItemId: 'item-1', quantity: 1, selectedOptionIds: [], note: '' }],
      p_rate_limit: 10,
      p_idempotency_key: validKey,
    });

    rpcFn.mockResolvedValueOnce({ data: null, error: { message: 'table session is not open' } });
    const closedRes = await createOrder(
      new Request('http://localhost/api/orders', {
        method: 'POST',
        headers: { 'x-table-token': validToken },
        body: JSON.stringify({ items: [{ menuItemId: 'item-1', quantity: 1 }] }),
      })
    );
    expect(closedRes.status).toBe(409);

    rpcFn.mockResolvedValueOnce({ data: null, error: { message: 'ordering is temporarily disabled' } });
    const disabledRes = await createOrder(
      new Request('http://localhost/api/orders', {
        method: 'POST',
        headers: { 'x-table-token': validToken },
        body: JSON.stringify({ items: [{ menuItemId: 'item-1', quantity: 1 }] }),
      })
    );
    expect(disabledRes.status).toBe(503);
  });

  it('allows guest to cancel own new order and rejects non-new with 409', async () => {
    rpcFn.mockResolvedValueOnce({ data: { id: validOrderId, status: 'cancelled', cancel_reason: 'Khách tự hủy' }, error: null });
    const res = await cancelGuestOrder(
      new Request(`http://localhost/api/orders/${validOrderId}/cancel`, {
        method: 'POST',
        headers: { 'x-table-token': validToken },
      }),
      { params: Promise.resolve({ orderId: validOrderId }) }
    );
    expect(res.status).toBe(200);

    rpcFn.mockResolvedValueOnce({ data: null, error: { message: 'only new orders can be cancelled by guest' } });
    const errRes = await cancelGuestOrder(
      new Request(`http://localhost/api/orders/${validOrderId}/cancel`, {
        method: 'POST',
        headers: { 'x-table-token': validToken },
      }),
      { params: Promise.resolve({ orderId: validOrderId }) }
    );
    expect(errRes.status).toBe(409);
  });

  it('requires cancel_reason when admin cancels an order', async () => {
    getUserFn.mockResolvedValueOnce({ data: { user: { id: 'admin-1', app_metadata: { role: 'admin' } } }, error: null });
    const missingReason = await patchOrderStatus(
      new Request(`http://localhost/api/orders/${validOrderId}/status`, {
        method: 'PATCH',
        headers: { authorization: 'Bearer jwt' },
        body: JSON.stringify({ status: 'cancelled' }),
      }),
      { params: Promise.resolve({ orderId: validOrderId }) }
    );
    expect(missingReason.status).toBe(400);

    getUserFn.mockResolvedValueOnce({ data: { user: { id: 'admin-1', app_metadata: { role: 'admin' } } }, error: null });
    singleFn.mockResolvedValueOnce({ data: { id: validOrderId, status: 'cancelled', cancel_reason: 'Hết hàng' }, error: null });
    const withReason = await patchOrderStatus(
      new Request(`http://localhost/api/orders/${validOrderId}/status`, {
        method: 'PATCH',
        headers: { authorization: 'Bearer jwt' },
        body: JSON.stringify({ status: 'cancelled', cancel_reason: 'Hết hàng' }),
      }),
      { params: Promise.resolve({ orderId: validOrderId }) }
    );
    expect(withReason.status).toBe(200);
    expect(updateFn).toHaveBeenCalledWith({ status: 'cancelled', cancel_reason: 'Hết hàng' });
  });

  it('computes bill grand_total from non-cancelled orders in current session', async () => {
    maybeSingleFn
      .mockResolvedValueOnce({ data: { table_number: 1 }, error: null })
      .mockResolvedValueOnce({ data: { id: 'sess-1', opened_at: '2026-12-20T01:00:00Z' }, error: null });
    orderFn.mockResolvedValueOnce({
      data: [
        { id: 'o1', status: 'served', total_amount: 120000, order_items: [] },
        { id: 'o2', status: 'new', total_amount: 0, order_items: [] },
      ],
      error: null,
    });
    const res = await getBill(
      new Request('http://localhost/api/orders/bill', { headers: { 'x-table-token': validToken } })
    );
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.grand_total).toBe(120000);
    expect(body.orders).toHaveLength(2);
  });

  it('opens and closes table sessions and blocks close with open orders (409)', async () => {
    getUserFn.mockResolvedValueOnce({ data: { user: { id: 'admin-1', app_metadata: { role: 'admin' } } }, error: null });
    rpcFn.mockResolvedValueOnce({ data: { id: 'sess-1', table_id: validTableId, closed_at: null }, error: null });
    const openRes = await openTable(
      new Request(`http://localhost/api/admin/tables/${validTableId}/open`, {
        method: 'POST',
        headers: { authorization: 'Bearer jwt' },
      }),
      { params: Promise.resolve({ tableId: validTableId }) }
    );
    expect(openRes.status).toBe(201);

    getUserFn.mockResolvedValueOnce({ data: { user: { id: 'admin-1', app_metadata: { role: 'admin' } } }, error: null });
    rpcFn.mockResolvedValueOnce({ data: null, error: { message: 'cannot close table with open orders' } });
    const blockedClose = await closeTable(
      new Request(`http://localhost/api/admin/tables/${validTableId}/close`, {
        method: 'POST',
        headers: { authorization: 'Bearer jwt' },
        body: JSON.stringify({}),
      }),
      { params: Promise.resolve({ tableId: validTableId }) }
    );
    expect(blockedClose.status).toBe(409);
  });

  it('toggles global ordering_enabled setting as admin', async () => {
    getUserFn.mockResolvedValueOnce({ data: { user: { id: 'admin-1', app_metadata: { role: 'admin' } } }, error: null });
    singleFn.mockResolvedValueOnce({ data: { ordering_enabled: false, updated_at: '2026-12-20T02:00:00Z' }, error: null });
    const res = await patchSettings(
      new Request('http://localhost/api/admin/settings', {
        method: 'PATCH',
        headers: { authorization: 'Bearer jwt' },
        body: JSON.stringify({ ordering_enabled: false }),
      })
    );
    expect(res.status).toBe(200);
    expect((await res.json()).ordering_enabled).toBe(false);
  });

  it('aggregates daily report in Asia/Ho_Chi_Minh timezone', async () => {
    getUserFn.mockResolvedValueOnce({ data: { user: { id: 'admin-1', app_metadata: { role: 'admin' } } }, error: null });
    orderFn.mockResolvedValueOnce({
      data: [
        {
          id: 'b1',
          total: 240000,
          paid_method: 'transfer',
          paid_at: '2026-12-20T11:30:00Z', // 18:30 Asia/Ho_Chi_Minh
          created_at: '2026-12-20T11:20:00Z',
          items_snapshot: [{ menu_item_id: 'm1', name: 'Ốc hương', quantity: 2, line_total: 240000 }],
        },
      ],
      error: null,
    });
    (lteFn as unknown as ReturnType<typeof vi.fn>)
      .mockReturnValueOnce({ order: orderFn })
      .mockResolvedValueOnce({
        data: [
          { id: 'o1', status: 'paid' },
          { id: 'o2', status: 'cancelled' },
        ],
        error: null,
      });
    const res = await getDailyReport(
      new Request('http://localhost/api/admin/reports/daily?date=2026-12-20', {
        headers: { authorization: 'Bearer jwt' },
      })
    );
    expect(res.status).toBe(200);
    const report = await res.json();
    expect(report.timezone).toBe('Asia/Ho_Chi_Minh');
    expect(report.total_revenue).toBe(240000);
    expect(report.transfer_revenue).toBe(240000);
    expect(report.cash_revenue).toBe(0);
    expect(report.paid_bill_count).toBe(1);
    expect(report.paid_order_count).toBe(1);
    expect(report.total_order_count).toBe(2);
    expect(report.cancelled_order_count).toBe(1);
    expect(report.top_items[0]).toMatchObject({ name: 'Ốc hương', quantity: 2, revenue: 240000 });
    expect(report.hourly_revenue[18]).toMatchObject({ hour: 18, revenue: 240000, order_count: 1 });
  });
});
