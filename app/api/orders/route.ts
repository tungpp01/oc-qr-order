import { NextResponse } from 'next/server';
import { createServiceRequestClient, hasValidTableToken, orderRateLimit } from '../../../lib/supabase/server';

type LineItem = {
  menuItemId: string;
  quantity?: number;
  weight_g?: number;
  selectedOptionIds?: string[];
  note?: string;
};

const uuidRe = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function POST(request: Request) {
  if (!hasValidTableToken(request)) return NextResponse.json({ error: 'Invalid table token' }, { status: 401 });

  const idempotencyKey = request.headers.get('idempotency-key')?.trim() || null;
  if (idempotencyKey && !uuidRe.test(idempotencyKey)) {
    return NextResponse.json({ error: 'Idempotency-Key must be a valid UUID' }, { status: 400 });
  }

  let body: { items?: LineItem[] };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON' }, { status: 400 });
  }
  if (!Array.isArray(body.items) || body.items.length === 0) {
    return NextResponse.json({ error: 'items is required' }, { status: 400 });
  }

  const items = body.items.map(({ menuItemId, quantity, weight_g, selectedOptionIds = [], note = '' }) => ({
    menuItemId,
    ...(quantity !== undefined ? { quantity } : {}),
    ...(weight_g !== undefined ? { weight_g } : {}),
    selectedOptionIds,
    note,
  }));

  const hasInvalidItem = items.some((item) => {
    if (typeof item.menuItemId !== 'string' || !Array.isArray(item.selectedOptionIds) || typeof item.note !== 'string') {
      return true;
    }
    const hasQty = item.quantity !== undefined;
    const hasWeight = item.weight_g !== undefined;
    if (!hasQty && !hasWeight) return true;
    if (hasQty && (!Number.isInteger(item.quantity) || (item.quantity as number) < 1)) return true;
    if (hasWeight && (!Number.isInteger(item.weight_g) || (item.weight_g as number) < 1)) return true;
    return false;
  });

  if (hasInvalidItem) {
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
        : msg.includes('session is not open')
          ? 409
          : 400;
    return NextResponse.json({ error: error.message }, { status });
  }
  return NextResponse.json(data, { status: 201 });
}
