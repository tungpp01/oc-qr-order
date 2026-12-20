import { NextResponse } from 'next/server';
import { requireAdmin } from '../../../../../../lib/supabase/server';

const uuidRe = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ orderItemId: string }> }
) {
  const supabase = await requireAdmin(request);
  if (!supabase) {
    return NextResponse.json({ error: 'Admin authentication required' }, { status: 401 });
  }

  const { orderItemId } = await params;
  if (!uuidRe.test(orderItemId)) {
    return NextResponse.json({ error: 'Invalid order item id' }, { status: 400 });
  }

  let body: { actual_weight_g?: unknown };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON' }, { status: 400 });
  }

  const actualWeightG = body.actual_weight_g;
  if (typeof actualWeightG !== 'number' || !Number.isInteger(actualWeightG) || actualWeightG <= 0) {
    return NextResponse.json(
      { error: 'actual_weight_g must be a positive integer (grams)' },
      { status: 400 }
    );
  }

  const { data, error } = await supabase.rpc('set_order_item_actual_weight', {
    p_order_item_id: orderItemId,
    p_actual_weight_g: actualWeightG,
  });

  if (error) {
    const msg = error.message.toLowerCase();
    const status = msg.includes('not found')
      ? 404
      : msg.includes('paid or cancelled')
        ? 409
        : 400;
    return NextResponse.json({ error: error.message }, { status });
  }

  return NextResponse.json(data);
}
