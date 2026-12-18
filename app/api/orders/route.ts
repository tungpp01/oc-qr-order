import { NextResponse } from 'next/server';
import { createServiceRequestClient, hasValidTableToken, orderRateLimit } from '../../../lib/supabase/server';

type LineItem = { menuItemId: string; quantity: number; selectedOptionIds?: string[]; note?: string };

export async function POST(request: Request) {
  if (!hasValidTableToken(request)) return NextResponse.json({ error: 'Invalid table token' }, { status: 401 });
  let body: { items?: LineItem[] };
  try { body = await request.json(); } catch { return NextResponse.json({ error: 'Invalid JSON' }, { status: 400 }); }
  if (!Array.isArray(body.items) || body.items.length === 0) return NextResponse.json({ error: 'items is required' }, { status: 400 });
  const items = body.items.map(({ menuItemId, quantity, selectedOptionIds = [], note = '' }) => ({ menuItemId, quantity, selectedOptionIds, note }));
  if (items.some((item) => typeof item.menuItemId !== 'string' || !Number.isInteger(item.quantity) || item.quantity < 1 || !Array.isArray(item.selectedOptionIds) || typeof item.note !== 'string')) {
    return NextResponse.json({ error: 'Invalid item payload' }, { status: 400 });
  }

  const { data, error } = await createServiceRequestClient(request).rpc('create_order', { p_items: items, p_rate_limit: orderRateLimit() });
  if (error) return NextResponse.json({ error: error.message }, { status: error.message.includes('rate limit') ? 429 : 400 });
  return NextResponse.json(data, { status: 201 });
}
