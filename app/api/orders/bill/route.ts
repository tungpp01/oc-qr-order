import { NextResponse } from 'next/server';
import { createRequestClient, hasValidTableToken } from '../../../../lib/supabase/server';

type RawBillOrderItem = {
  id: string;
  menu_item_id: string;
  quantity: number;
  ordered_weight_g?: number | null;
  actual_weight_g?: number | null;
  is_estimated?: boolean | null;
  selected_options?: unknown;
  note?: string;
  unit_price?: number | null;
  options_price?: number | null;
  line_total?: number | null;
  menu_items?: { name: string; sale_unit?: string } | { name: string; sale_unit?: string }[] | null;
};

type RawBillOrder = {
  id: string;
  session_id?: string | null;
  status: string;
  created_at: string;
  updated_at?: string;
  total_amount?: number | null;
  order_items?: RawBillOrderItem[];
};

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
        'id,session_id,status,created_at,updated_at,total_amount,order_items(id,menu_item_id,quantity,ordered_weight_g,actual_weight_g,is_estimated,selected_options,note,unit_price,options_price,line_total,menu_items(name,sale_unit))'
      )
      .neq('status', 'cancelled')
      .order('created_at', { ascending: true }),
  ]);

  if (tableRes.error) return NextResponse.json({ error: tableRes.error.message }, { status: 400 });
  if (!tableRes.data) return NextResponse.json({ error: 'Invalid table token' }, { status: 401 });
  if (ordersRes.error) return NextResponse.json({ error: ordersRes.error.message }, { status: 400 });

  const orders = ((ordersRes.data ?? []) as RawBillOrder[]).map((order) => {
    const items = (order.order_items ?? []).map((item) => ({
      ...item,
      weight_g: item.ordered_weight_g ?? null,
      ordered_weight_g: item.ordered_weight_g ?? null,
      actual_weight_g: item.actual_weight_g ?? null,
      is_estimated: Boolean(item.is_estimated),
    }));
    return {
      ...order,
      is_estimated: items.some((i) => i.is_estimated),
      order_items: items,
    };
  });

  const grandTotal = orders.reduce((sum, o) => sum + (o.total_amount ?? 0), 0);
  const isEstimated = orders.some((o) => o.is_estimated);

  return NextResponse.json({
    table_number: tableRes.data.table_number,
    is_open: Boolean(sessionRes.data),
    session_id: sessionRes.data?.id ?? null,
    opened_at: sessionRes.data?.opened_at ?? null,
    orders,
    grand_total: grandTotal,
    is_estimated: isEstimated,
  });
}
