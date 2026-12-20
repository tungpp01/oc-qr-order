import { NextResponse } from 'next/server';
import { requireAdmin } from '../../../../../../lib/supabase/server';
import { buildVietQrPayload } from '../../../../../../lib/vietqr';

const uuidRe = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function GET(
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

  const [billRes, settingsRes] = await Promise.all([
    supabase.from('bills').select('*,tables(table_number)').eq('id', billId).maybeSingle(),
    supabase
      .from('settings')
      .select('bank_bin,bank_name,bank_account_number,bank_account_name,transfer_prefix')
      .eq('id', 1)
      .maybeSingle(),
  ]);

  if (billRes.error) return NextResponse.json({ error: billRes.error.message }, { status: 400 });
  if (!billRes.data) return NextResponse.json({ error: 'Bill not found' }, { status: 404 });

  const bill = billRes.data;
  const joinedTable = bill.tables as { table_number: number } | { table_number: number }[] | null;
  const tableNumber = Array.isArray(joinedTable)
    ? (joinedTable[0]?.table_number ?? 0)
    : (joinedTable?.table_number ?? 0);

  const vietqr = settingsRes.data
    ? buildVietQrPayload({
        bank: settingsRes.data,
        amount: bill.total,
        tableNumber,
        billCode: bill.bill_code,
      })
    : null;

  return NextResponse.json({
    shop_name: 'Sáng Ốc',
    bill_id: bill.id,
    session_id: bill.session_id,
    table_number: tableNumber,
    bill_code: bill.bill_code,
    bill_date: bill.bill_date,
    status: bill.status,
    paid_method: bill.paid_method,
    void_reason: bill.void_reason,
    created_at: bill.created_at,
    paid_at: bill.paid_at,
    items: Array.isArray(bill.items_snapshot) ? bill.items_snapshot : [],
    subtotal: bill.subtotal,
    discount_amount: bill.discount_amount,
    discount_reason: bill.discount_reason,
    service_fee_percent: bill.service_fee_percent,
    service_fee_amount: bill.service_fee_amount,
    total: bill.total,
    vietqr,
  });
}
