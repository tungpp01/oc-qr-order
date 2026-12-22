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
import { POST as rejectSession } from '../app/api/admin/sessions/[sessionId]/reject/route';
import { GET as getAdminOrders } from '../app/api/admin/orders/route';
import { PATCH as patchAdminSettings } from '../app/api/admin/settings/route';

const token = '20000000-0000-0000-0000-000000000001';
const sessionUuid = '50000000-0000-0000-0000-000000000001';

describe('Auto-open table sessions APIs', () => {
  beforeEach(() => {
    rpc.mockReset();
    from.mockReset();
    requireAdmin.mockReset();
  });

  it('POST /api/orders returns 409 with clear pending message when session is awaiting confirmation', async () => {
    rpc.mockResolvedValueOnce({
      data: null,
      error: { message: 'table session is pending staff confirmation' },
    });
    const req = new Request('http://localhost/api/orders', {
      method: 'POST',
      headers: { 'x-table-token': token, 'content-type': 'application/json' },
      body: JSON.stringify({
        items: [{ menuItemId: '40000000-0000-0000-0000-000000000001', quantity: 1 }],
      }),
    });
    const res = await createOrder(req);
    expect(res.status).toBe(409);
    const json = await res.json();
    expect(json.error).toContain('chờ nhân viên xác nhận');
  });

  it('POST /api/admin/sessions/:id/reject requires admin and non-empty reason', async () => {
    requireAdmin.mockResolvedValueOnce(null);
    const unauth = await rejectSession(
      new Request(`http://localhost/api/admin/sessions/${sessionUuid}/reject`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ reason: 'Bàn không có khách' }),
      }),
      { params: Promise.resolve({ sessionId: sessionUuid }) }
    );
    expect(unauth.status).toBe(401);

    requireAdmin.mockResolvedValueOnce({ rpc: vi.fn() });
    const noReason = await rejectSession(
      new Request(`http://localhost/api/admin/sessions/${sessionUuid}/reject`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', authorization: 'Bearer jwt' },
        body: JSON.stringify({ reason: '   ' }),
      }),
      { params: Promise.resolve({ sessionId: sessionUuid }) }
    );
    expect(noReason.status).toBe(400);

    const adminRpc = vi.fn().mockResolvedValueOnce({
      data: { id: sessionUuid, status: 'closed', close_reason: 'Bàn không có khách' },
      error: null,
    });
    requireAdmin.mockResolvedValueOnce({ rpc: adminRpc });
    const ok = await rejectSession(
      new Request(`http://localhost/api/admin/sessions/${sessionUuid}/reject`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', authorization: 'Bearer jwt' },
        body: JSON.stringify({ reason: 'Bàn không có khách' }),
      }),
      { params: Promise.resolve({ sessionId: sessionUuid }) }
    );
    expect(ok.status).toBe(200);
    expect(adminRpc).toHaveBeenCalledWith('reject_table_session', {
      p_session_id: sessionUuid,
      p_reason: 'Bàn không có khách',
    });
  });

  it('GET /api/admin/orders includes session_status and is_new_table flag', async () => {
    const orderFn = vi.fn().mockResolvedValueOnce({
      data: [
        { id: 'o1', session_id: 's1', status: 'new', table_sessions: { status: 'pending' }, order_items: [] },
        { id: 'o2', session_id: 's2', status: 'preparing', table_sessions: { status: 'active' }, order_items: [] },
      ],
      error: null,
    });
    const inFn = vi.fn().mockReturnValueOnce({ order: orderFn });
    const selectFn = vi.fn().mockReturnValueOnce({ in: inFn });
    requireAdmin.mockResolvedValueOnce({ from: vi.fn().mockReturnValueOnce({ select: selectFn }) });

    const res = await getAdminOrders(
      new Request('http://localhost/api/admin/orders?status=new,preparing', {
        headers: { authorization: 'Bearer jwt' },
      })
    );
    expect(res.status).toBe(200);
    const json = await res.json();
    expect(json[0]).toMatchObject({ id: 'o1', session_status: 'pending', is_new_table: true });
    expect(json[1]).toMatchObject({ id: 'o2', session_status: 'active', is_new_table: false });
  });

  it('PATCH /api/admin/settings updates auto_open_enabled, pending_max_items, and session_idle_hours', async () => {
    const single = vi.fn().mockResolvedValueOnce({
      data: {
        ordering_enabled: true,
        auto_open_enabled: false,
        pending_max_items: 15,
        session_idle_hours: 6,
      },
      error: null,
    });
    const select = vi.fn().mockReturnValueOnce({ single });
    const eq = vi.fn().mockReturnValueOnce({ select });
    const update = vi.fn().mockReturnValueOnce({ eq });
    requireAdmin.mockResolvedValueOnce({ from: vi.fn().mockReturnValueOnce({ update }) });

    const res = await patchAdminSettings(
      new Request('http://localhost/api/admin/settings', {
        method: 'PATCH',
        headers: { 'content-type': 'application/json', authorization: 'Bearer jwt' },
        body: JSON.stringify({
          auto_open_enabled: false,
          pending_max_items: 15,
          session_idle_hours: 6,
        }),
      })
    );
    expect(res.status).toBe(200);
    const json = await res.json();
    expect(json).toMatchObject({
      auto_open_enabled: false,
      pending_max_items: 15,
      session_idle_hours: 6,
    });
  });
});
