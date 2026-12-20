import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  buildTransferContent,
  buildVietQrPayload,
  crc16CcittFalse,
  sanitizeTransferContent,
} from '../lib/vietqr';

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

import { POST as finalizeBill } from '../app/api/admin/sessions/[sessionId]/bill/route';
import { POST as payBill } from '../app/api/admin/bills/[billId]/pay/route';
import { POST as voidBill } from '../app/api/admin/bills/[billId]/void/route';
import { GET as getCurrentBill } from '../app/api/bills/current/route';
import { GET as getPrintData } from '../app/api/admin/bills/[billId]/print-data/route';
import { GET as getDailyReport } from '../app/api/admin/reports/daily/route';

const sessionUuid = '50000000-0000-0000-0000-000000000001';
const billUuid = '70000000-0000-0000-0000-000000000001';
const token = '20000000-0000-0000-0000-000000000001';

describe('VietQR EMVCo / NAPAS 247 & CRC16', () => {
  it('matches known CRC-16/CCITT-FALSE standard test vectors', () => {
    expect(crc16CcittFalse('123456789')).toBe('29B1');
    expect(crc16CcittFalse('')).toBe('FFFF');
    expect(crc16CcittFalse('A')).toBe('B915');
  });

  it('sanitizes Vietnamese transfer content to ASCII <= 25 chars', () => {
    expect(sanitizeTransferContent('Sáng Ốc — Bàn 01 #0042')).toBe('SANG OC BAN 01 0042');
    const built = buildTransferContent('SÁNG ỐC ĐẶC BIỆT QUẬN 1', 12, '0042');
    expect(built.length).toBeLessThanOrEqual(25);
    expect(/^[A-Z0-9 ]+$/.test(built)).toBe(true);
    expect(buildTransferContent('SANGOC', 1, '0042')).toBe('SANGOC B01 0042');
  });

  it('builds a valid EMVCo NAPAS 247 VietQR string with valid trailing CRC16', () => {
    const result = buildVietQrPayload({
      bank: {
        bank_bin: '970436',
        bank_name: 'Vietcombank',
        bank_account_number: '0123456789',
        bank_account_name: 'NGUYEN VAN A',
        transfer_prefix: 'SANGOC',
      },
      amount: 150000,
      tableNumber: 1,
      billCode: '0042',
    });

    expect(result).not.toBeNull();
    expect(result!.transfer_content).toBe('SANGOC B01 0042');
    expect(result!.payload).toContain('0010A000000727');
    expect(result!.payload).toContain('0006970436');
    expect(result!.payload).toContain('01100123456789');
    expect(result!.payload).toContain('0208QRIBFTTA');
    expect(result!.payload).toContain('5303704');
    expect(result!.payload).toContain('5406150000');
    expect(result!.payload).toContain('5802VN');
    expect(result!.payload).toContain('0815SANGOC B01 0042');

    const bodyWithoutCrc = result!.payload.slice(0, -4);
    const trailingCrc = result!.payload.slice(-4);
    expect(bodyWithoutCrc.endsWith('6304')).toBe(true);
    expect(trailingCrc).toBe(crc16CcittFalse(bodyWithoutCrc));
  });
});

describe('Round 5 Bills & Reports APIs', () => {
  beforeEach(() => {
    rpc.mockReset();
    from.mockReset();
    requireAdmin.mockReset();
  });

  it('POST /api/admin/sessions/:id/bill rejects discount without reason (400) and unfinished orders (409)', async () => {
    requireAdmin.mockResolvedValue({ auth: { getUser: vi.fn().mockResolvedValue({ data: { user: { id: 'u1' } } }) }, rpc: vi.fn() });
    const badReq = new Request(`http://localhost/api/admin/sessions/${sessionUuid}/bill`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', authorization: 'Bearer jwt' },
      body: JSON.stringify({ discount_amount: 10000, discount_reason: '' }),
    });
    expect((await finalizeBill(badReq, { params: Promise.resolve({ sessionId: sessionUuid }) })).status).toBe(400);

    const adminRpc = vi.fn().mockResolvedValueOnce({
      data: null,
      error: { message: 'cannot finalize bill while orders are still new or preparing' },
    });
    requireAdmin.mockResolvedValueOnce({
      auth: { getUser: vi.fn().mockResolvedValue({ data: { user: { id: 'u1' } } }) },
      rpc: adminRpc,
    });
    const unfinishedReq = new Request(`http://localhost/api/admin/sessions/${sessionUuid}/bill`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', authorization: 'Bearer jwt' },
      body: JSON.stringify({}),
    });
    expect((await finalizeBill(unfinishedReq, { params: Promise.resolve({ sessionId: sessionUuid }) })).status).toBe(409);
  });

  it('POST /api/admin/bills/:id/pay validates method and returns 409 on non-open bill', async () => {
    requireAdmin.mockResolvedValue({ rpc: vi.fn() });
    const badMethod = new Request(`http://localhost/api/admin/bills/${billUuid}/pay`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', authorization: 'Bearer jwt' },
      body: JSON.stringify({ method: 'crypto' }),
    });
    expect((await payBill(badMethod, { params: Promise.resolve({ billId: billUuid }) })).status).toBe(400);

    requireAdmin.mockResolvedValueOnce({
      rpc: vi.fn().mockResolvedValueOnce({ data: null, error: { message: 'only open bills can be paid' } }),
    });
    const alreadyPaid = new Request(`http://localhost/api/admin/bills/${billUuid}/pay`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', authorization: 'Bearer jwt' },
      body: JSON.stringify({ method: 'cash' }),
    });
    expect((await payBill(alreadyPaid, { params: Promise.resolve({ billId: billUuid }) })).status).toBe(409);
  });

  it('POST /api/admin/bills/:id/void requires reason', async () => {
    requireAdmin.mockResolvedValueOnce({ rpc: vi.fn() });
    const req = new Request(`http://localhost/api/admin/bills/${billUuid}/void`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', authorization: 'Bearer jwt' },
      body: JSON.stringify({ reason: '   ' }),
    });
    expect((await voidBill(req, { params: Promise.resolve({ billId: billUuid }) })).status).toBe(400);
  });

  it('GET /api/bills/current returns null when no open bill is finalized yet', async () => {
    from.mockImplementation((table: string) => {
      if (table === 'tables') {
        return { select: () => ({ maybeSingle: () => Promise.resolve({ data: { table_number: 3 }, error: null }) }) };
      }
      if (table === 'bills') {
        return {
          select: () => ({
            eq: () => ({
              order: () => ({
                limit: () => ({
                  maybeSingle: () => Promise.resolve({ data: null, error: null }),
                }),
              }),
            }),
          }),
        };
      }
      return { select: () => ({ eq: () => ({ maybeSingle: () => Promise.resolve({ data: null, error: null }) }) }) };
    });

    const req = new Request('http://localhost/api/bills/current', {
      headers: { 'x-table-token': token },
    });
    const res = await getCurrentBill(req);
    expect(res.status).toBe(200);
    const json = await res.json();
    expect(json.bill).toBeNull();
    expect(json.vietqr).toBeNull();
  });

  it('GET /api/admin/bills/:id/print-data returns Sáng Ốc header and VietQR payload', async () => {
    const adminFrom = vi.fn().mockImplementation((table: string) => {
      if (table === 'bills') {
        return {
          select: () => ({
            eq: () => ({
              maybeSingle: () =>
                Promise.resolve({
                  data: {
                    id: billUuid,
                    session_id: sessionUuid,
                    bill_code: '0042',
                    bill_date: '2026-12-20',
                    status: 'open',
                    paid_method: null,
                    void_reason: '',
                    created_at: '2026-12-20T10:00:00Z',
                    paid_at: null,
                    items_snapshot: [{ name: 'Ốc hương xào bơ tỏi', quantity: 2, line_total: 240000 }],
                    subtotal: 240000,
                    discount_amount: 20000,
                    discount_reason: 'Khách quen',
                    service_fee_percent: 5,
                    service_fee_amount: 11000,
                    total: 231000,
                    tables: { table_number: 2 },
                  },
                  error: null,
                }),
            }),
          }),
        };
      }
      return {
        select: () => ({
          eq: () => ({
            maybeSingle: () =>
              Promise.resolve({
                data: {
                  bank_bin: '970436',
                  bank_name: 'Vietcombank',
                  bank_account_number: '0123456789',
                  bank_account_name: 'SANG OC',
                  transfer_prefix: 'SANGOC',
                },
                error: null,
              }),
          }),
        }),
      };
    });
    requireAdmin.mockResolvedValueOnce({ from: adminFrom });

    const req = new Request(`http://localhost/api/admin/bills/${billUuid}/print-data`, {
      headers: { authorization: 'Bearer jwt' },
    });
    const res = await getPrintData(req, { params: Promise.resolve({ billId: billUuid }) });
    expect(res.status).toBe(200);
    const json = await res.json();
    expect(json.shop_name).toBe('Sáng Ốc');
    expect(json.bill_code).toBe('0042');
    expect(json.total).toBe(231000);
    expect(json.vietqr.transfer_content).toBe('SANGOC B02 0042');
  });

  it('GET /api/admin/reports/daily calculates revenue from paid bills split by cash and transfer', async () => {
    const adminFrom = vi.fn().mockImplementation((table: string) => {
      if (table === 'bills') {
        return {
          select: () => ({
            eq: () => ({
              gte: () => ({
                lte: () => ({
                  order: () =>
                    Promise.resolve({
                      data: [
                        {
                          id: 'b1',
                          total: 200000,
                          paid_method: 'cash',
                          paid_at: '2026-12-20T12:00:00.000Z',
                          created_at: '2026-12-20T11:50:00.000Z',
                          items_snapshot: [{ menu_item_id: 'i1', name: 'Ốc hương', quantity: 2, line_total: 200000 }],
                        },
                        {
                          id: 'b2',
                          total: 350000,
                          paid_method: 'transfer',
                          paid_at: '2026-12-20T13:00:00.000Z',
                          created_at: '2026-12-20T12:50:00.000Z',
                          items_snapshot: [{ menu_item_id: 'i2', name: 'Lẩu thái', quantity: 1, line_total: 350000 }],
                        },
                      ],
                      error: null,
                    }),
                }),
              }),
            }),
          }),
        };
      }
      return {
        select: () => ({
          gte: () => ({
            lte: () =>
              Promise.resolve({
                data: [
                  { id: 'o1', status: 'paid' },
                  { id: 'o2', status: 'paid' },
                  { id: 'o3', status: 'cancelled' },
                ],
                error: null,
              }),
          }),
        }),
      };
    });
    requireAdmin.mockResolvedValueOnce({ from: adminFrom });

    const req = new Request('http://localhost/api/admin/reports/daily?date=2026-12-20', {
      headers: { authorization: 'Bearer jwt' },
    });
    const res = await getDailyReport(req);
    expect(res.status).toBe(200);
    const json = await res.json();
    expect(json.total_revenue).toBe(550000);
    expect(json.cash_revenue).toBe(200000);
    expect(json.transfer_revenue).toBe(350000);
    expect(json.paid_bill_count).toBe(2);
    expect(json.cash_bill_count).toBe(1);
    expect(json.transfer_bill_count).toBe(1);
    expect(json.cancelled_order_count).toBe(1);
  });
});
