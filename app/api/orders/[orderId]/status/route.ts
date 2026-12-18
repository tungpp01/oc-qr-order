import { NextResponse } from 'next/server';
import { requireAdmin } from '../../../../../lib/supabase/server';

const statuses = ['new', 'preparing', 'served', 'paid', 'cancelled'];

export async function PATCH(request: Request, { params }: { params: Promise<{ orderId: string }> }) {
  const supabase = await requireAdmin(request);
  if (!supabase) return NextResponse.json({ error: 'Admin authentication required' }, { status: 401 });
  let body: { status?: string };
  try { body = await request.json(); } catch { return NextResponse.json({ error: 'Invalid JSON' }, { status: 400 }); }
  if (!body.status || !statuses.includes(body.status)) return NextResponse.json({ error: 'Invalid status' }, { status: 400 });
  const { orderId } = await params;
  const { data, error } = await supabase.from('orders').update({ status: body.status }).eq('id', orderId).select().single();
  if (error) return NextResponse.json({ error: error.message }, { status: 403 });
  return NextResponse.json(data);
}
