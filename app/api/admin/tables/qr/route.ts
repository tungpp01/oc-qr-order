import { NextResponse } from 'next/server';
import { requireAdmin } from '../../../../../lib/supabase/server';

export async function GET(request: Request) {
  const supabase = await requireAdmin(request);
  if (!supabase) return NextResponse.json({ error: 'Admin authentication required' }, { status: 401 });
  const baseUrl = process.env.BASE_URL?.replace(/\/$/, '');
  if (!baseUrl) return NextResponse.json({ error: 'BASE_URL is not configured' }, { status: 500 });

  const [tablesRes, sessionsRes, openBillsRes] = await Promise.all([
    supabase.from('tables').select('id,table_number,token').order('table_number'),
    supabase.from('table_sessions').select('id,table_id,status,opened_at').is('closed_at', null),
    supabase.from('bills').select('id,session_id,bill_code,total').eq('status', 'open'),
  ]);
  if (tablesRes.error) return NextResponse.json({ error: tablesRes.error.message }, { status: 400 });

  const openByTable = new Map(
    (sessionsRes.data ?? []).map((s: { id: string; table_id: string; status: 'pending' | 'active' | 'closed'; opened_at: string }) => [s.table_id, s])
  );
  const openBillBySession = new Map(
    (openBillsRes.data ?? []).map((b: { id: string; session_id: string; bill_code: string; total: number }) => [
      b.session_id,
      b,
    ])
  );

  return NextResponse.json(
    tablesRes.data.map((table) => {
      const openSession = openByTable.get(table.id);
      const openBill = openSession ? openBillBySession.get(openSession.id) : undefined;
      return {
        ...table,
        url: `${baseUrl}/b/${table.token}`,
        is_open: Boolean(openSession),
        session_status: openSession?.status ?? 'closed',
        session_id: openSession?.id ?? null,
        opened_at: openSession?.opened_at ?? null,
        open_bill_id: openBill?.id ?? null,
        open_bill_code: openBill?.bill_code ?? null,
        open_bill_total: openBill?.total ?? null,
      };
    })
  );
}
