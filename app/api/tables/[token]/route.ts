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
    supabase.from('table_sessions').select('id,status,opened_at').is('closed_at', null).maybeSingle(),
    supabase
      .from('settings')
      .select('ordering_enabled,auto_open_enabled,pending_max_items,session_idle_hours')
      .eq('id', 1)
      .maybeSingle(),
  ]);

  if (tableRes.error) return NextResponse.json({ error: tableRes.error.message }, { status: 400 });
  if (!tableRes.data) return NextResponse.json({ error: 'Table not found' }, { status: 404 });

  const sessionStatus = (sessionRes.data?.status as 'pending' | 'active' | 'closed' | undefined) ?? 'closed';

  return NextResponse.json({
    table_number: tableRes.data.table_number,
    is_open: Boolean(sessionRes.data),
    session_status: sessionStatus,
    session_id: sessionRes.data?.id ?? null,
    opened_at: sessionRes.data?.opened_at ?? null,
    ordering_enabled: settingsRes.data?.ordering_enabled ?? true,
    auto_open_enabled: settingsRes.data?.auto_open_enabled ?? true,
    pending_max_items: settingsRes.data?.pending_max_items ?? 20,
    session_idle_hours: settingsRes.data?.session_idle_hours ?? 4,
  });
}
