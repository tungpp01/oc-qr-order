import { NextResponse } from 'next/server';
import { createServiceRequestClient, hasValidTableToken } from '../../../../../lib/supabase/server';

const uuidRe = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function POST(request: Request, { params }: { params: Promise<{ orderId: string }> }) {
  if (!hasValidTableToken(request)) {
    return NextResponse.json({ error: 'Invalid table token' }, { status: 401 });
  }
  const { orderId } = await params;
  if (!uuidRe.test(orderId)) {
    return NextResponse.json({ error: 'Invalid order ID' }, { status: 400 });
  }

  const { data, error } = await createServiceRequestClient(request).rpc('cancel_guest_order', {
    p_order_id: orderId,
  });

  if (error) {
    const msg = error.message.toLowerCase();
    const status = msg.includes('not found') ? 404 : msg.includes('only new orders') ? 409 : 400;
    return NextResponse.json({ error: error.message }, { status });
  }
  return NextResponse.json(data);
}
