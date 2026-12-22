import { NextResponse } from 'next/server';
import { requireAdmin } from '../../../../../../lib/supabase/server';

const uuidRe = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function POST(
  request: Request,
  { params }: { params: Promise<{ sessionId: string }> }
) {
  const supabase = await requireAdmin(request);
  if (!supabase) {
    return NextResponse.json({ error: 'Admin authentication required' }, { status: 401 });
  }

  const { sessionId } = await params;
  if (!uuidRe.test(sessionId)) {
    return NextResponse.json({ error: 'Invalid session id' }, { status: 400 });
  }

  let body: { reason?: unknown };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON' }, { status: 400 });
  }

  const reason = typeof body.reason === 'string' ? body.reason.trim() : '';
  if (!reason) {
    return NextResponse.json({ error: 'reason is required when rejecting a session' }, { status: 400 });
  }

  const { data, error } = await supabase.rpc('reject_table_session', {
    p_session_id: sessionId,
    p_reason: reason.slice(0, 200),
  });

  if (error) {
    const msg = error.message.toLowerCase();
    const status = msg.includes('not found') ? 404 : msg.includes('already closed') ? 409 : 400;
    return NextResponse.json({ error: error.message }, { status });
  }

  return NextResponse.json(data);
}
