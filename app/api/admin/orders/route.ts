import { NextResponse } from 'next/server';
import { requireAdmin } from '../../../../lib/supabase/server';

const statuses = ['new', 'preparing', 'served', 'paid', 'cancelled'];

type RawAdminOrderItem = {
  id: string;
  menu_item_id?: string;
  quantity: number;
  ordered_weight_g?: number | null;
  actual_weight_g?: number | null;
  is_estimated?: boolean | null;
  note?: string;
  unit_price?: number | null;
  options_price?: number | null;
  line_total?: number | null;
  selected_options?: unknown;
  menu_items?: { name: string; sale_unit?: string } | { name: string; sale_unit?: string }[] | null;
};

type RawAdminOrder = {
  id: string;
  session_id?: string | null;
  status: string;
  cancel_reason?: string;
  created_at: string;
  updated_at?: string;
  total_amount?: number | null;
  tables?: { table_number: number } | { table_number: number }[] | null;
  order_items?: RawAdminOrderItem[];
};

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
      'id,session_id,status,cancel_reason,created_at,updated_at,total_amount,tables(table_number),order_items(id,menu_item_id,quantity,ordered_weight_g,actual_weight_g,is_estimated,note,unit_price,options_price,line_total,selected_options,menu_items(name,sale_unit))'
    )
    .in('status', requested)
    .order('created_at');
  if (error) return NextResponse.json({ error: error.message }, { status: 400 });

  const enriched = ((data ?? []) as RawAdminOrder[]).map((order) => {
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

  return NextResponse.json(enriched);
}
