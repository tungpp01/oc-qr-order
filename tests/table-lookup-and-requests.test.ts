import { beforeEach, describe, expect, it, vi } from 'vitest';

const tableMaybeSingle = vi.fn();
const tableSingle = vi.fn();
const requestSingle = vi.fn();
const requestInsert = vi.fn(() => ({ select: () => ({ single: requestSingle }) }));
const from = vi.fn((table: string) => table === 'tables'
  ? { select: () => ({ maybeSingle: tableMaybeSingle, single: tableSingle }) }
  : { insert: requestInsert });

vi.mock('server-only', () => ({}));
vi.mock('@supabase/supabase-js', () => ({ createClient: vi.fn(() => ({ from })) }));

import { GET } from '../app/api/tables/[token]/route';
import { POST } from '../app/api/table-requests/route';

const validToken = '20000000-0000-0000-0000-000000000001';

describe('table lookup and table-request notes', () => {
  beforeEach(() => vi.clearAllMocks());

  it('returns only table_number for a valid token', async () => {
    tableMaybeSingle.mockResolvedValueOnce({ data: { table_number: 7, id: 'internal-id', token: validToken }, error: null });
    const response = await GET(new Request(`http://localhost/api/tables/${validToken}`), { params: Promise.resolve({ token: validToken }) });
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ table_number: 7 });
  });

  it('returns 404 for an unknown token', async () => {
    tableMaybeSingle.mockResolvedValueOnce({ data: null, error: null });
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
