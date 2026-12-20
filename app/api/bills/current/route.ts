import { NextResponse } from 'next/server';
import { createRequestClient, hasValidTableToken } from '../../../../lib/supabase/server';
import { buildVietQrPayload } from '../../../../lib/vietqr';

export async function GET(request: Request) {
  if (!hasValidTableToken(request)) {
    return NextResponse.json({ error: 'Invalid table token' }, { status: 401 });
  }

  const supabase = createRequestClient(request);
  const [tableRes, billRes, settingsRes] = await Promise.all([
    supabase.from('tables').select('table_number').maybeSingle(),
    supabase
      .from('bills')
      .select(
        'id,session_id,table_id,bill_date,bill_code,items_snapshot,subtotal,discount_amount,discount_reason,service_fee_percent,service_fee_amount,total,status,created_at'
      )
      .eq('status', 'open')
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle(),
    supabase
      .from('settings')
      .select('bank_bin,bank_name,bank_account_number,bank_account_name,transfer_prefix')
      .eq('id', 1)
      .maybeSingle(),
  ]);

  if (tableRes.error) return NextResponse.json({ error: tableRes.error.message }, { status: 400 });
  if (!tableRes.data) return NextResponse.json({ error: 'Invalid table token' }, { status: 401 });
  if (billRes.error) return NextResponse.json({ error: billRes.error.message }, { status: 400 });

  const bill = billRes.data ?? null;
  if (!bill) {
    return NextResponse.json({
      table_number: tableRes.data.table_number,
      bill: null,
      vietqr: null,
    });
  }

  const vietqr = settingsRes.data
    ? buildVietQrPayload({
        bank: settingsRes.data,
        amount: bill.total,
        tableNumber: tableRes.data.table_number,
        billCode: bill.bill_code,
      })
    : null;

  return NextResponse.json({
    table_number: tableRes.data.table_number,
    bill,
    vietqr,
  });
}
