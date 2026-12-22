import { NextResponse } from 'next/server';
import { requireAdmin } from '../../../../lib/supabase/server';

const statuses = ['new', 'preparing', 'served', 'paid', 'cancelled'];

type RawAdminOrder = {
  id: string;
  session_id?: string | null;
  status: string;
  cancel_reason?: string;
  created_at: string;
  updated_at?: string;
  total_amount?: number | null;
  tables?: { table_number: number } | { table_number: number }[] | null;
  table_sessions?: { status: 'pending' | 'active' | 'closed' } | { status: 'pending' | 'active' | 'closed' }[] | null;
  order_items?: unknown[];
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
      'id,session_id,status,cancel_reason,created_at,updated_at,total_amount,tables(table_number),table_sessions(status),order_items(quantity,note,unit_price,options_price,line_total,selected_options,menu_items(name))'
    )
    .in('status', requested)
    .order('created_at');
  if (error) return NextResponse.json({ error: error.message }, { status: 400 });

  const enriched = ((data ?? []) as RawAdminOrder[]).map((order) => {
    const sessJoin = order.table_sessions;
    const sessionStatus = Array.isArray(sessJoin)
      ? (sessJoin[0]?.status ?? null)
      : (sessJoin?.status ?? null);
    return {
      ...order,
      session_status: sessionStatus,
      is_new_table: sessionStatus === 'pending',
    };
  });

  return NextResponse.json(enriched);
}
