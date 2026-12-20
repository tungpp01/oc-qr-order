import { NextResponse } from 'next/server';
import { createRequestClient, hasValidTableToken } from '../../../../lib/supabase/server';

export async function GET(request: Request) {
  if (!hasValidTableToken(request)) {
    return NextResponse.json({ error: 'Invalid table token' }, { status: 401 });
  }

  const supabase = createRequestClient(request);
  const [tableRes, sessionRes, ordersRes] = await Promise.all([
    supabase.from('tables').select('table_number').maybeSingle(),
    supabase.from('table_sessions').select('id,opened_at').is('closed_at', null).maybeSingle(),
    supabase
      .from('orders')
      .select(
        'id,session_id,status,created_at,updated_at,total_amount,order_items(id,menu_item_id,quantity,selected_options,note,unit_price,options_price,line_total,menu_items(name))'
      )
      .neq('status', 'cancelled')
      .order('created_at', { ascending: true }),
  ]);

  if (tableRes.error) return NextResponse.json({ error: tableRes.error.message }, { status: 400 });
  if (!tableRes.data) return NextResponse.json({ error: 'Invalid table token' }, { status: 401 });
  if (ordersRes.error) return NextResponse.json({ error: ordersRes.error.message }, { status: 400 });

  const orders = ordersRes.data ?? [];
  const grandTotal = orders.reduce((sum, o) => sum + (o.total_amount ?? 0), 0);

  return NextResponse.json({
    table_number: tableRes.data.table_number,
    is_open: Boolean(sessionRes.data),
    session_id: sessionRes.data?.id ?? null,
    opened_at: sessionRes.data?.opened_at ?? null,
    orders,
    grand_total: grandTotal,
  });
}
