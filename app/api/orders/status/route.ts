import { NextResponse } from 'next/server';
import { createRequestClient, hasValidTableToken } from '../../../../lib/supabase/server';

export async function GET(request: Request) {
  if (!hasValidTableToken(request)) return NextResponse.json({ error: 'Invalid table token' }, { status: 401 });
  const { data, error } = await createRequestClient(request)
    .from('orders')
    .select('id,session_id,status,cancel_reason,created_at,updated_at,total_amount,order_items(id,menu_item_id,quantity,selected_options,note,unit_price,options_price,line_total)')
    .order('created_at', { ascending: false });
  if (error) return NextResponse.json({ error: error.message }, { status: 400 });
  return NextResponse.json(data);
}
