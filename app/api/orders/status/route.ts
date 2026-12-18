import { NextResponse } from 'next/server';
import { createRequestClient, hasValidTableToken } from '../../../../lib/supabase/server';

export async function GET(request: Request) {
  if (!hasValidTableToken(request)) return NextResponse.json({ error: 'Invalid table token' }, { status: 401 });
  const { data, error } = await createRequestClient(request)
    .from('orders')
    .select('id,status,created_at,updated_at,order_items(id,menu_item_id,quantity,selected_options,note)')
    .order('created_at', { ascending: false });
  if (error) return NextResponse.json({ error: error.message }, { status: 400 });
  return NextResponse.json(data);
}
