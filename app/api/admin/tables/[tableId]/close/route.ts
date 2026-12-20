import { NextResponse } from 'next/server';
import { requireAdmin } from '../../../../../../lib/supabase/server';

export async function POST(request: Request, { params }: { params: Promise<{ tableId: string }> }) {
  const supabase = await requireAdmin(request);
  if (!supabase) {
    return NextResponse.json({ error: 'Admin authentication required' }, { status: 401 });
  }

  let body: { force?: boolean; reason?: string } = {};
  try {
    const text = await request.text();
    if (text.trim()) body = JSON.parse(text);
  } catch {
    return NextResponse.json({ error: 'Invalid JSON' }, { status: 400 });
  }

  const force = Boolean(body.force);
  const reason = typeof body.reason === 'string' ? body.reason.trim().slice(0, 200) : '';
  const { tableId } = await params;

  const { data, error } = await supabase.rpc('close_table_session', {
    p_table_id: tableId,
    p_force: force,
    p_reason: reason,
  });

  if (error) {
    const msg = error.message.toLowerCase();
    const status = msg.includes('open orders')
      ? 409
      : msg.includes('no open session')
        ? 404
        : 400;
    return NextResponse.json({ error: error.message }, { status });
  }
  return NextResponse.json(data);
}
