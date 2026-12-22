import { NextResponse } from 'next/server';
import { createServiceRequestClient, hasValidTableToken, orderRateLimit } from '../../../lib/supabase/server';

type LineItem = { menuItemId: string; quantity: number; selectedOptionIds?: string[]; note?: string };
const uuidRe = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function POST(request: Request) {
  if (!hasValidTableToken(request)) return NextResponse.json({ error: 'Invalid table token' }, { status: 401 });

  const idempotencyKey = request.headers.get('idempotency-key')?.trim() || null;
  if (idempotencyKey && !uuidRe.test(idempotencyKey)) {
    return NextResponse.json({ error: 'Idempotency-Key must be a valid UUID' }, { status: 400 });
  }

  let body: { items?: LineItem[] };
  try { body = await request.json(); } catch { return NextResponse.json({ error: 'Invalid JSON' }, { status: 400 }); }
  if (!Array.isArray(body.items) || body.items.length === 0) return NextResponse.json({ error: 'items is required' }, { status: 400 });
  const items = body.items.map(({ menuItemId, quantity, selectedOptionIds = [], note = '' }) => ({ menuItemId, quantity, selectedOptionIds, note }));
  if (items.some((item) => typeof item.menuItemId !== 'string' || !Number.isInteger(item.quantity) || item.quantity < 1 || !Array.isArray(item.selectedOptionIds) || typeof item.note !== 'string')) {
    return NextResponse.json({ error: 'Invalid item payload' }, { status: 400 });
  }

  const rpcArgs: Record<string, unknown> = { p_items: items, p_rate_limit: orderRateLimit() };
  if (idempotencyKey) rpcArgs.p_idempotency_key = idempotencyKey;

  const { data, error } = await createServiceRequestClient(request).rpc('create_order', rpcArgs);
  if (error) {
    const msg = error.message.toLowerCase();
    const status = msg.includes('rate limit')
      ? 429
      : msg.includes('temporarily disabled')
        ? 503
        : msg.includes('session is not open') ||
            msg.includes('bill already finalized') ||
            msg.includes('pending staff confirmation')
          ? 409
          : 400;
    const errorMessage = msg.includes('pending staff confirmation')
      ? 'Bàn đang chờ nhân viên xác nhận, chưa thể gửi thêm order.'
      : error.message;
    return NextResponse.json({ error: errorMessage }, { status });
  }
  return NextResponse.json(data, { status: 201 });
}
