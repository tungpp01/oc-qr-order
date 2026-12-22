import { beforeEach, describe, expect, it, vi } from 'vitest';

const tableMaybeSingle = vi.fn();
const tableSingle = vi.fn();
const sessionMaybeSingle = vi.fn();
const settingsMaybeSingle = vi.fn();
const requestSingle = vi.fn();
const requestInsert = vi.fn(() => ({ select: () => ({ single: requestSingle }) }));
const from = vi.fn((table: string) => {
  if (table === 'tables') {
    return { select: () => ({ maybeSingle: tableMaybeSingle, single: tableSingle }) };
  }
  if (table === 'table_sessions') {
    return { select: () => ({ is: () => ({ maybeSingle: sessionMaybeSingle }) }) };
  }
  if (table === 'settings') {
    return { select: () => ({ eq: () => ({ maybeSingle: settingsMaybeSingle }) }) };
  }
  return { insert: requestInsert };
});

vi.mock('server-only', () => ({}));
vi.mock('@supabase/supabase-js', () => ({ createClient: vi.fn(() => ({ from })) }));

import { GET } from '../app/api/tables/[token]/route';
import { POST } from '../app/api/table-requests/route';

const validToken = '20000000-0000-0000-0000-000000000001';

describe('table lookup and table-request notes', () => {
  beforeEach(() => vi.clearAllMocks());

  it('returns public table status without leaking internal id or token', async () => {
    tableMaybeSingle.mockResolvedValueOnce({ data: { table_number: 7, id: 'internal-id', token: validToken }, error: null });
    sessionMaybeSingle.mockResolvedValueOnce({ data: { id: 'sess-7', status: 'active', opened_at: '2026-12-20T01:00:00Z' }, error: null });
    settingsMaybeSingle.mockResolvedValueOnce({ data: { ordering_enabled: true, auto_open_enabled: true, pending_max_items: 20, session_idle_hours: 4 }, error: null });
    const response = await GET(new Request(`http://localhost/api/tables/${validToken}`), { params: Promise.resolve({ token: validToken }) });
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({
      table_number: 7,
      is_open: true,
      session_status: 'active',
      session_id: 'sess-7',
      opened_at: '2026-12-20T01:00:00Z',
      ordering_enabled: true,
      auto_open_enabled: true,
      pending_max_items: 20,
      session_idle_hours: 4,
    });
  });

  it('returns 404 for an unknown token', async () => {
    tableMaybeSingle.mockResolvedValueOnce({ data: null, error: null });
    sessionMaybeSingle.mockResolvedValueOnce({ data: null, error: null });
    settingsMaybeSingle.mockResolvedValueOnce({ data: { ordering_enabled: true }, error: null });
    const response = await GET(new Request(`http://localhost/api/tables/${validToken}`), { params: Promise.resolve({ token: validToken }) });
    expect(response.status).toBe(404);
  });

  it('trims and persists a valid request note', async () => {
    tableSingle.mockResolvedValueOnce({ data: { id: 'table-1' }, error: null });
    requestSingle.mockResolvedValueOnce({ data: { id: 'request-1', note: 'Xin thêm đá' }, error: null });
    const response = await POST(new Request('http://localhost/api/table-requests', { method: 'POST', headers: { 'x-table-token': validToken }, body: JSON.stringify({ type: 'call_staff', note: '  Xin thêm đá  ' }) }));
    expect(response.status).toBe(201);
    expect(requestInsert).toHaveBeenCalledWith({ table_id: 'table-1', type: 'call_staff', note: 'Xin thêm đá' });
  });

  it('rejects a request note longer than 100 characters', async () => {
    const response = await POST(new Request('http://localhost/api/table-requests', { method: 'POST', headers: { 'x-table-token': validToken }, body: JSON.stringify({ type: 'call_staff', note: 'a'.repeat(101) }) }));
    expect(response.status).toBe(400);
    expect(requestInsert).not.toHaveBeenCalled();
  });
});
