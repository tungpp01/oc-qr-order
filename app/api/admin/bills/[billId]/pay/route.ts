import { NextResponse } from 'next/server';
import { requireAdmin } from '../../../../../../lib/supabase/server';

const uuidRe = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function POST(
  request: Request,
  { params }: { params: Promise<{ billId: string }> }
) {
  const supabase = await requireAdmin(request);
  if (!supabase) {
    return NextResponse.json({ error: 'Admin authentication required' }, { status: 401 });
  }

  const { billId } = await params;
  if (!uuidRe.test(billId)) {
    return NextResponse.json({ error: 'Invalid bill id' }, { status: 400 });
  }

  let body: { method?: unknown };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON' }, { status: 400 });
  }

  if (body.method !== 'cash' && body.method !== 'transfer') {
    return NextResponse.json({ error: 'method must be cash or transfer' }, { status: 400 });
  }

  const { data, error } = await supabase.rpc('pay_bill', {
    p_bill_id: billId,
    p_method: body.method,
  });

  if (error) {
    const msg = error.message.toLowerCase();
    const status = msg.includes('not found') ? 404 : msg.includes('only open') ? 409 : 400;
    return NextResponse.json({ error: error.message }, { status });
  }

  return NextResponse.json(data);
}
