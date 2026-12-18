import { beforeEach, describe, expect, it, vi } from 'vitest';

const rpc = vi.fn();
const getUser = vi.fn();
const single = vi.fn();
const select = vi.fn(() => ({ single }));
const eq = vi.fn(() => ({ select }));
const update = vi.fn(() => ({ eq }));
const from = vi.fn(() => ({ update }));
vi.mock('server-only', () => ({}));
vi.mock('@supabase/supabase-js', () => ({ createClient: vi.fn(() => ({ rpc, auth: { getUser }, from })) }));

import { POST } from '../app/api/orders/route';
import { PATCH } from '../app/api/orders/[orderId]/status/route';

describe('order flow', () => {
  beforeEach(() => { vi.clearAllMocks(); });
  it('creates an order using the QR table token', async () => {
    rpc.mockResolvedValueOnce({ data: { id: 'order-1', status: 'new' }, error: null });
    const response = await POST(new Request('http://localhost/api/orders', { method: 'POST', headers: { 'x-table-token': '20000000-0000-0000-0000-000000000001' }, body: JSON.stringify({ items: [{ menuItemId: 'item-1', quantity: 2, price: 1, selectedOptions: [{ price: 1 }] }] }) }));
    expect(response.status).toBe(201);
    expect(rpc).toHaveBeenCalledWith('create_order', { p_items: [{ menuItemId: 'item-1', quantity: 2, selectedOptionIds: [], note: '' }], p_rate_limit: 10 });
  });
  it('rejects a missing or short table token', async () => {
    const response = await POST(new Request('http://localhost/api/orders', { method: 'POST', body: JSON.stringify({ items: [] }) }));
    expect(response.status).toBe(401);
  });
  it('returns 429 when the database rate limit is reached', async () => {
    rpc.mockResolvedValueOnce({ data: null, error: { message: 'order rate limit exceeded' } });
    const response = await POST(new Request('http://localhost/api/orders', { method: 'POST', headers: { 'x-table-token': '20000000-0000-0000-0000-000000000001' }, body: JSON.stringify({ items: [{ menuItemId: 'item-1', quantity: 1 }] }) }));
    expect(response.status).toBe(429);
  });
  it('lets an authenticated admin request a status change', async () => {
    getUser.mockResolvedValueOnce({ data: { user: { id: 'admin-1', app_metadata: { role: 'admin' } } }, error: null });
    single.mockResolvedValueOnce({ data: { id: 'order-1', status: 'preparing' }, error: null });
    const response = await PATCH(new Request('http://localhost/api/orders/order-1/status', { method: 'PATCH', headers: { authorization: 'Bearer jwt' }, body: JSON.stringify({ status: 'preparing' }) }), { params: Promise.resolve({ orderId: 'order-1' }) });
    expect(response.status).toBe(200);
    expect(update).toHaveBeenCalledWith({ status: 'preparing' });
  });
  it('rejects a signed-in user who is not an admin', async () => {
    getUser.mockResolvedValueOnce({ data: { user: { id: 'user-1', app_metadata: {} } }, error: null });
    const response = await PATCH(new Request('http://localhost/api/orders/order-1/status', { method: 'PATCH', headers: { authorization: 'Bearer jwt' }, body: JSON.stringify({ status: 'preparing' }) }), { params: Promise.resolve({ orderId: 'order-1' }) });
    expect(response.status).toBe(401);
  });
  it('rejects a status PATCH with no admin credential', async () => {
    const response = await PATCH(new Request('http://localhost/api/orders/order-1/status', { method: 'PATCH', body: JSON.stringify({ status: 'preparing' }) }), { params: Promise.resolve({ orderId: 'order-1' }) });
    expect(response.status).toBe(401);
  });
});
