import { NextResponse } from 'next/server';
import { createRequestClient, hasValidTableToken } from '../../../../lib/supabase/server';

type RawOrderItem = {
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
};

type RawOrder = {
  id: string;
  session_id?: string | null;
  status: string;
  cancel_reason?: string;
  created_at: string;
  updated_at?: string;
  total_amount?: number | null;
  order_items?: RawOrderItem[];
};

export async function GET(request: Request) {
  if (!hasValidTableToken(request)) return NextResponse.json({ error: 'Invalid table token' }, { status: 401 });
  const { data, error } = await createRequestClient(request)
    .from('orders')
    .select(
      'id,session_id,status,cancel_reason,created_at,updated_at,total_amount,order_items(id,menu_item_id,quantity,ordered_weight_g,actual_weight_g,is_estimated,selected_options,note,unit_price,options_price,line_total)'
    )
    .order('created_at', { ascending: false });
  if (error) return NextResponse.json({ error: error.message }, { status: 400 });

  const enriched = ((data ?? []) as RawOrder[]).map((order) => {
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
