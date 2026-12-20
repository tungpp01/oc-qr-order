import { NextResponse } from 'next/server';
import { requireAdmin } from '../../../../lib/supabase/server';

const validStatuses = ['open', 'paid', 'void'];

export async function GET(request: Request) {
  const supabase = await requireAdmin(request);
  if (!supabase) {
    return NextResponse.json({ error: 'Admin authentication required' }, { status: 401 });
  }

  const url = new URL(request.url);
  const rawStatus = url.searchParams.get('status');
  const sessionId = url.searchParams.get('session_id');

  let query = supabase
    .from('bills')
    .select('*,tables(table_number)')
    .order('created_at', { ascending: false })
    .limit(100);

  if (rawStatus) {
    const requested = rawStatus.split(',').filter(Boolean);
    if (!requested.length || requested.some((s) => !validStatuses.includes(s))) {
      return NextResponse.json({ error: 'Invalid status filter' }, { status: 400 });
    }
    query = query.in('status', requested);
  }

  if (sessionId) {
    query = query.eq('session_id', sessionId);
  }

  const { data, error } = await query;
  if (error) return NextResponse.json({ error: error.message }, { status: 400 });
  return NextResponse.json(data ?? []);
}
