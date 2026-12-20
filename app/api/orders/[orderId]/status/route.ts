import { NextResponse } from 'next/server';
import { requireAdmin } from '../../../../../lib/supabase/server';

const statuses = ['new', 'preparing', 'served', 'paid', 'cancelled'];

export async function PATCH(request: Request, { params }: { params: Promise<{ orderId: string }> }) {
  const supabase = await requireAdmin(request);
  if (!supabase) return NextResponse.json({ error: 'Admin authentication required' }, { status: 401 });
  let body: { status?: string; cancel_reason?: string };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON' }, { status: 400 });
  }
  if (!body.status || !statuses.includes(body.status)) {
    return NextResponse.json({ error: 'Invalid status' }, { status: 400 });
  }

  const updatePayload: { status: string; cancel_reason?: string } = { status: body.status };
  if (body.status === 'cancelled') {
    const reason = typeof body.cancel_reason === 'string' ? body.cancel_reason.trim() : '';
    if (!reason) {
      return NextResponse.json({ error: 'cancel_reason is required when cancelling an order' }, { status: 400 });
    }
    updatePayload.cancel_reason = reason.slice(0, 200);
  }

  const { orderId } = await params;
  const { data, error } = await supabase.from('orders').update(updatePayload).eq('id', orderId).select().single();
  if (error) {
    const msg = error.message.toLowerCase();
    const status = msg.includes('not weighed') ? 409 : 403;
    return NextResponse.json({ error: error.message }, { status });
  }
  return NextResponse.json(data);
}
