import { NextResponse } from 'next/server';
import { requireAdmin } from '../../../../../lib/supabase/server';

export async function GET(request: Request) {
  const supabase = await requireAdmin(request);
  if (!supabase) return NextResponse.json({ error: 'Admin authentication required' }, { status: 401 });
  const baseUrl = process.env.BASE_URL?.replace(/\/$/, '');
  if (!baseUrl) return NextResponse.json({ error: 'BASE_URL is not configured' }, { status: 500 });

  const [tablesRes, sessionsRes] = await Promise.all([
    supabase.from('tables').select('id,table_number,token').order('table_number'),
    supabase.from('table_sessions').select('id,table_id,opened_at').is('closed_at', null),
  ]);
  if (tablesRes.error) return NextResponse.json({ error: tablesRes.error.message }, { status: 400 });

  const openByTable = new Map(
    (sessionsRes.data ?? []).map((s: { id: string; table_id: string; opened_at: string }) => [s.table_id, s])
  );

  return NextResponse.json(
    tablesRes.data.map((table) => {
      const openSession = openByTable.get(table.id);
      return {
        ...table,
        url: `${baseUrl}/b/${table.token}`,
        is_open: Boolean(openSession),
        session_id: openSession?.id ?? null,
        opened_at: openSession?.opened_at ?? null,
      };
    })
  );
}
