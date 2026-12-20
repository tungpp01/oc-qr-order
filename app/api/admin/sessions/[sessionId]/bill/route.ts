import { NextResponse } from 'next/server';
import { requireAdmin } from '../../../../../../lib/supabase/server';
import { buildVietQrPayload } from '../../../../../../lib/vietqr';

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

  let body: {
    discount_amount?: unknown;
    discount_reason?: unknown;
    force?: unknown;
    force_reason?: unknown;
  } = {};
  try {
    const text = await request.text();
    if (text.trim()) body = JSON.parse(text);
  } catch {
    return NextResponse.json({ error: 'Invalid JSON' }, { status: 400 });
  }

  const discountAmount = body.discount_amount === undefined ? 0 : body.discount_amount;
  if (typeof discountAmount !== 'number' || !Number.isInteger(discountAmount) || discountAmount < 0) {
    return NextResponse.json({ error: 'discount_amount must be a non-negative integer' }, { status: 400 });
  }

  const discountReason = typeof body.discount_reason === 'string' ? body.discount_reason.trim() : '';
  if (discountAmount > 0 && !discountReason) {
    return NextResponse.json({ error: 'discount_reason is required when discount_amount > 0' }, { status: 400 });
  }

  const force = body.force === true;
  const forceReason = typeof body.force_reason === 'string' ? body.force_reason.trim() : '';
  if (force && !forceReason) {
    return NextResponse.json({ error: 'force_reason is required when force is true' }, { status: 400 });
  }

  const { data: userRes } = await supabase.auth.getUser();
  const createdBy = userRes?.user?.id ?? null;

  const { data: bill, error } = await supabase.rpc('finalize_session_bill', {
    p_session_id: sessionId,
    p_discount_amount: discountAmount,
    p_discount_reason: discountReason,
    p_force: force,
    p_force_reason: forceReason,
    p_created_by: createdBy,
  });

  if (error) {
    const msg = error.message.toLowerCase();
    const status = msg.includes('not found')
      ? 404
      : msg.includes('already') || msg.includes('still new or preparing') || msg.includes('closed')
        ? 409
        : 400;
    return NextResponse.json({ error: error.message }, { status });
  }

  const [tableRes, settingsRes] = await Promise.all([
    supabase.from('tables').select('table_number').eq('id', bill.table_id).maybeSingle(),
    supabase
      .from('settings')
      .select('bank_bin,bank_name,bank_account_number,bank_account_name,transfer_prefix')
      .eq('id', 1)
      .maybeSingle(),
  ]);

  const tableNumber = tableRes.data?.table_number ?? 0;
  const vietqr = settingsRes.data
    ? buildVietQrPayload({
        bank: settingsRes.data,
        amount: bill.total,
        tableNumber,
        billCode: bill.bill_code,
      })
    : null;

  return NextResponse.json(
    {
      ...bill,
      table_number: tableNumber,
      vietqr,
    },
    { status: 201 }
  );
}
