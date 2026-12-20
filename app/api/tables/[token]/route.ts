import { NextResponse } from 'next/server';
import { createRequestClient } from '../../../../lib/supabase/server';

const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function GET(request: Request, { params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  if (!uuid.test(token)) return NextResponse.json({ error: 'Table not found' }, { status: 404 });
  const tokenRequest = new Request(request.url, { headers: { 'x-table-token': token } });
  const supabase = createRequestClient(tokenRequest);

  const [tableRes, sessionRes, settingsRes] = await Promise.all([
    supabase.from('tables').select('id,table_number').maybeSingle(),
    supabase.from('table_sessions').select('id,opened_at').is('closed_at', null).maybeSingle(),
    supabase.from('settings').select('ordering_enabled').eq('id', 1).maybeSingle(),
  ]);

  if (tableRes.error) return NextResponse.json({ error: tableRes.error.message }, { status: 400 });
  if (!tableRes.data) return NextResponse.json({ error: 'Table not found' }, { status: 404 });

  return NextResponse.json({
    table_number: tableRes.data.table_number,
    is_open: Boolean(sessionRes.data),
    session_id: sessionRes.data?.id ?? null,
    opened_at: sessionRes.data?.opened_at ?? null,
    ordering_enabled: settingsRes.data?.ordering_enabled ?? true,
  });
}
