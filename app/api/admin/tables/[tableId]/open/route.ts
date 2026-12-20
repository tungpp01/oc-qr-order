import { NextResponse } from 'next/server';
import { requireAdmin } from '../../../../../../lib/supabase/server';

export async function POST(request: Request, { params }: { params: Promise<{ tableId: string }> }) {
  const supabase = await requireAdmin(request);
  if (!supabase) {
    return NextResponse.json({ error: 'Admin authentication required' }, { status: 401 });
  }
  const { tableId } = await params;
  const { data, error } = await supabase.rpc('open_table_session', { p_table_id: tableId });
  if (error) {
    const status = error.message.toLowerCase().includes('not found') ? 404 : 400;
    return NextResponse.json({ error: error.message }, { status });
  }
  return NextResponse.json(data, { status: 201 });
}
