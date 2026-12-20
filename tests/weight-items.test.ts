import { beforeEach, describe, expect, it, vi } from 'vitest';

const rpc = vi.fn();
const from = vi.fn();
const requireAdmin = vi.fn();

vi.mock('../lib/supabase/server', () => ({
  createServiceRequestClient: () => ({ rpc }),
  createRequestClient: () => ({ from }),
  hasValidTableToken: (req: Request) => Boolean(req.headers.get('x-table-token')),
  orderRateLimit: () => 10,
  requireAdmin: (...args: unknown[]) => requireAdmin(...args),
}));

import { POST as createOrder } from '../app/api/orders/route';
import { PATCH as updateOrderItemWeight } from '../app/api/admin/order-items/[orderItemId]/weight/route';
import { PATCH as updateOrderStatus } from '../app/api/orders/[orderId]/status/route';
import { GET as getDailyReport } from '../app/api/admin/reports/daily/route';

const token = '20000000-0000-0000-0000-000000000001';
const itemUuid = '40000000-0000-0000-0000-000000000001';
const orderItemUuid = '60000000-0000-0000-0000-000000000001';

describe('Weight-based items API', () => {
  beforeEach(() => {
    rpc.mockReset();
    from.mockReset();
    requireAdmin.mockReset();
  });

  it('POST /api/orders accepts weight_g for weight items and forwards to create_order', async () => {
    rpc.mockResolvedValueOnce({
      data: { id: 'o-weight', status: 'new', total_amount: 126000 },
      error: null,
    });
    const req = new Request('http://localhost/api/orders', {
      method: 'POST',
      headers: { 'x-table-token': token, 'content-type': 'application/json' },
      body: JSON.stringify({
        items: [{ menuItemId: itemUuid, weight_g: 300, selectedOptionIds: [], note: 'Ít cay' }],
      }),
    });
    const res = await createOrder(req);
    expect(res.status).toBe(201);
    expect(rpc).toHaveBeenCalledWith('create_order', {
      p_items: [{ menuItemId: itemUuid, weight_g: 300, selectedOptionIds: [], note: 'Ít cay' }],
      p_rate_limit: 10,
    });
  });

  it('POST /api/orders rejects non-integer or non-positive weight_g with 400', async () => {
    const req = new Request('http://localhost/api/orders', {
      method: 'POST',
      headers: { 'x-table-token': token, 'content-type': 'application/json' },
      body: JSON.stringify({ items: [{ menuItemId: itemUuid, weight_g: 150.5 }] }),
    });
    const res = await createOrder(req);
    expect(res.status).toBe(400);
    expect(rpc).not.toHaveBeenCalled();
  });

  it('PATCH /api/admin/order-items/:id/weight rejects guest/unauthenticated calls with 401', async () => {
    requireAdmin.mockResolvedValueOnce(null);
    const req = new Request(`http://localhost/api/admin/order-items/${orderItemUuid}/weight`, {
      method: 'PATCH',
      headers: { 'x-table-token': token, 'content-type': 'application/json' },
      body: JSON.stringify({ actual_weight_g: 320 }),
    });
    const res = await updateOrderItemWeight(req, { params: Promise.resolve({ orderItemId: orderItemUuid }) });
    expect(res.status).toBe(401);
  });

  it('PATCH /api/admin/order-items/:id/weight updates actual_weight_g and returns recalculated totals', async () => {
    const adminRpc = vi.fn().mockResolvedValueOnce({
      data: {
        order_item: {
          id: orderItemUuid,
          weight_g: 300,
          ordered_weight_g: 300,
          actual_weight_g: 340,
          is_estimated: false,
          unit_price: 420000,
          options_price: 0,
          line_total: 143000,
        },
        order: { id: 'o-1', status: 'preparing', total_amount: 143000 },
      },
      error: null,
    });
    requireAdmin.mockResolvedValueOnce({ rpc: adminRpc });

    const req = new Request(`http://localhost/api/admin/order-items/${orderItemUuid}/weight`, {
      method: 'PATCH',
      headers: { 'content-type': 'application/json', authorization: 'Bearer admin-jwt' },
      body: JSON.stringify({ actual_weight_g: 340 }),
    });
    const res = await updateOrderItemWeight(req, { params: Promise.resolve({ orderItemId: orderItemUuid }) });
    expect(res.status).toBe(200);
    const json = await res.json();
    expect(json.order_item.actual_weight_g).toBe(340);
    expect(json.order_item.is_estimated).toBe(false);
    expect(json.order.total_amount).toBe(143000);
    expect(adminRpc).toHaveBeenCalledWith('set_order_item_actual_weight', {
      p_order_item_id: orderItemUuid,
      p_actual_weight_g: 340,
    });
  });

  it('PATCH /api/admin/order-items/:id/weight returns 409 when order is already paid', async () => {
    const adminRpc = vi.fn().mockResolvedValueOnce({
      data: null,
      error: { message: 'cannot update weight for paid or cancelled order' },
    });
    requireAdmin.mockResolvedValueOnce({ rpc: adminRpc });

    const req = new Request(`http://localhost/api/admin/order-items/${orderItemUuid}/weight`, {
      method: 'PATCH',
      headers: { 'content-type': 'application/json', authorization: 'Bearer admin-jwt' },
      body: JSON.stringify({ actual_weight_g: 340 }),
    });
    const res = await updateOrderItemWeight(req, { params: Promise.resolve({ orderItemId: orderItemUuid }) });
    expect(res.status).toBe(409);
  });

  it('PATCH /api/orders/:orderId/status returns 409 when marking paid with unweighed weight items', async () => {
    const single = vi.fn().mockResolvedValueOnce({
      data: null,
      error: { message: 'cannot mark order as paid while weight items are not weighed' },
    });
    const select = vi.fn().mockReturnValueOnce({ single });
    const eq = vi.fn().mockReturnValueOnce({ select });
    const update = vi.fn().mockReturnValueOnce({ eq });
    requireAdmin.mockResolvedValueOnce({ from: vi.fn().mockReturnValueOnce({ update }) });

    const req = new Request('http://localhost/api/orders/o-1/status', {
      method: 'PATCH',
      headers: { 'content-type': 'application/json', authorization: 'Bearer admin-jwt' },
      body: JSON.stringify({ status: 'paid' }),
    });
    const res = await updateOrderStatus(req, { params: Promise.resolve({ orderId: 'o-1' }) });
    expect(res.status).toBe(409);
    const json = await res.json();
    expect(json.error).toContain('not weighed');
  });

  it('GET /api/admin/reports/daily computes kg totals and final revenue for weight items', async () => {
    const orderFn = vi.fn().mockResolvedValueOnce({
      data: [
        {
          id: 'o-paid',
          status: 'paid',
          total_amount: 318000,
          created_at: '2026-12-20T12:00:00.000Z',
          order_items: [
            {
              menu_item_id: itemUuid,
              quantity: 1,
              ordered_weight_g: 300,
              actual_weight_g: 350,
              is_estimated: false,
              line_total: 147000,
              menu_items: { name: 'Ốc hương xào bơ tỏi', sale_unit: 'weight' },
            },
            {
              menu_item_id: itemUuid,
              quantity: 1,
              ordered_weight_g: 400,
              actual_weight_g: 410,
              is_estimated: false,
              line_total: 171000,
              menu_items: { name: 'Ốc hương xào bơ tỏi', sale_unit: 'weight' },
            },
          ],
        },
      ],
      error: null,
    });
    const lte = vi.fn().mockReturnValueOnce({ order: orderFn });
    const gte = vi.fn().mockReturnValueOnce({ lte });
    const select = vi.fn().mockReturnValueOnce({ gte });
    requireAdmin.mockResolvedValueOnce({ from: vi.fn().mockReturnValueOnce({ select }) });

    const req = new Request('http://localhost/api/admin/reports/daily?date=2026-12-20', {
      headers: { authorization: 'Bearer admin-jwt' },
    });
    const res = await getDailyReport(req);
    expect(res.status).toBe(200);
    const json = await res.json();
    expect(json.total_revenue).toBe(318000);
    expect(json.top_items[0]).toMatchObject({
      menu_item_id: itemUuid,
      sale_unit: 'weight',
      total_weight_g: 760,
      total_weight_kg: 0.76,
      revenue: 318000,
    });
  });
});
