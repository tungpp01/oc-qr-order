import { beforeEach, describe, expect, it, vi } from 'vitest';

const orderFn = vi.fn();
const inFn = vi.fn(() => ({ order: orderFn }));
const selectFn = vi.fn();
const singleFn = vi.fn();
const eqFn = vi.fn(() => ({ select: () => ({ single: singleFn }) }));
const updateFn = vi.fn(() => ({ eq: eqFn }));
const getUserFn = vi.fn();
const fromFn = vi.fn(() => ({
  select: selectFn,
  update: updateFn,
}));

vi.mock('server-only', () => ({}));
vi.mock('@supabase/supabase-js', () => ({
  createClient: vi.fn(() => ({
    from: fromFn,
    auth: { getUser: getUserFn },
  })),
}));

import { GET as getGuestOrderStatus } from '../app/api/orders/status/route';
import { GET as getAdminOrders } from '../app/api/admin/orders/route';
import { PATCH as patchOrderStatus } from '../app/api/orders/[orderId]/status/route';

describe('order price snapshot responses', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('GET /api/orders/status selects and returns snapshot prices including 0', async () => {
    selectFn.mockReturnValueOnce({ order: orderFn });
    orderFn.mockResolvedValueOnce({
      data: [
        {
          id: 'order-zero',
          status: 'new',
          created_at: '2026-12-18T00:00:00Z',
          updated_at: '2026-12-18T00:00:00Z',
          total_amount: 0,
          order_items: [
            {
              id: 'oi-1',
              menu_item_id: 'item-free',
              quantity: 1,
              selected_options: [],
              note: '',
              unit_price: 0,
              options_price: 0,
              line_total: 0,
            },
          ],
        },
        {
          id: 'order-paid',
          status: 'preparing',
          created_at: '2026-12-18T00:01:00Z',
          updated_at: '2026-12-18T00:01:00Z',
          total_amount: 250000,
          order_items: [
            {
              id: 'oi-2',
              menu_item_id: 'item-1',
              quantity: 2,
              selected_options: [],
              note: 'ít cay',
              unit_price: 120000,
              options_price: 5000,
              line_total: 250000,
            },
          ],
        },
      ],
      error: null,
    });

    const res = await getGuestOrderStatus(
      new Request('http://localhost/api/orders/status', {
        headers: { 'x-table-token': '20000000-0000-0000-0000-000000000001' },
      })
    );

    expect(res.status).toBe(200);
    const selectArg = selectFn.mock.calls[0]?.[0] as string;
    expect(selectArg).toContain('total_amount');
    expect(selectArg).toContain('unit_price');
    expect(selectArg).toContain('options_price');
    expect(selectArg).toContain('line_total');

    const body = await res.json();
    expect(body[0].total_amount).toBe(0);
    expect(body[0].order_items[0]).toMatchObject({
      unit_price: 0,
      options_price: 0,
      line_total: 0,
    });
    expect(body[1].total_amount).toBe(250000);
    expect(body[1].order_items[0]).toMatchObject({
      unit_price: 120000,
      options_price: 5000,
      line_total: 250000,
    });
  });

  it('GET /api/admin/orders selects and returns snapshot prices including 0', async () => {
    getUserFn.mockResolvedValueOnce({
      data: { user: { id: 'admin-1', app_metadata: { role: 'admin' } } },
      error: null,
    });
    selectFn.mockReturnValueOnce({ in: inFn });
    orderFn.mockResolvedValueOnce({
      data: [
        {
          id: 'order-zero',
          status: 'new',
          created_at: '2026-12-18T00:00:00Z',
          updated_at: '2026-12-18T00:00:00Z',
          total_amount: 0,
          tables: { table_number: 1 },
          order_items: [
            {
              quantity: 2,
              note: '',
              unit_price: 0,
              options_price: 0,
              line_total: 0,
              selected_options: [],
              menu_items: { name: 'Trà đá miễn phí' },
            },
          ],
        },
      ],
      error: null,
    });

    const res = await getAdminOrders(
      new Request('http://localhost/api/admin/orders?status=new,preparing', {
        headers: { authorization: 'Bearer admin-jwt' },
      })
    );

    expect(res.status).toBe(200);
    const selectArg = selectFn.mock.calls[0]?.[0] as string;
    expect(selectArg).toContain('total_amount');
    expect(selectArg).toContain('unit_price');
    expect(selectArg).toContain('options_price');
    expect(selectArg).toContain('line_total');

    const body = await res.json();
    expect(body[0].total_amount).toBe(0);
    expect(body[0].order_items[0]).toMatchObject({
      unit_price: 0,
      options_price: 0,
      line_total: 0,
    });
  });

  it('PATCH /api/orders/:orderId/status preserves total_amount including 0', async () => {
    getUserFn.mockResolvedValueOnce({
      data: { user: { id: 'admin-1', app_metadata: { role: 'admin' } } },
      error: null,
    });
    singleFn.mockResolvedValueOnce({
      data: { id: 'order-zero', status: 'preparing', total_amount: 0 },
      error: null,
    });

    const res = await patchOrderStatus(
      new Request('http://localhost/api/orders/order-zero/status', {
        method: 'PATCH',
        headers: { authorization: 'Bearer admin-jwt' },
        body: JSON.stringify({ status: 'preparing' }),
      }),
      { params: Promise.resolve({ orderId: 'order-zero' }) }
    );

    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body).toMatchObject({ id: 'order-zero', status: 'preparing', total_amount: 0 });
  });
});
