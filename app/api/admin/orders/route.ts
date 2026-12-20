import { NextResponse } from 'next/server';
import { requireAdmin } from '../../../../lib/supabase/server';

const statuses = ['new', 'preparing', 'served', 'paid', 'cancelled'];

export async function GET(request: Request) {
  const s = await requireAdmin(request);
  if (!s) return NextResponse.json({ error: 'Admin authentication required' }, { status: 401 });
  const raw = new URL(request.url).searchParams.get('status') ?? 'new,preparing';
  const requested = raw.split(',').filter(Boolean);
  if (!requested.length || requested.some((v) => !statuses.includes(v))) {
    return NextResponse.json({ error: 'Invalid status filter' }, { status: 400 });
  }
  const { data, error } = await s
    .from('orders')
    .select(
      'id,session_id,status,cancel_reason,created_at,updated_at,total_amount,tables(table_number),order_items(quantity,note,unit_price,options_price,line_total,selected_options,menu_items(name))'
    )
    .in('status', requested)
    .order('created_at');
  return error ? NextResponse.json({ error: error.message }, { status: 400 }) : NextResponse.json(data);
}
