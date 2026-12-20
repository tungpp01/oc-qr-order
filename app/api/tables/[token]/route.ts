import { NextResponse } from 'next/server';
import { createRequestClient } from '../../../../lib/supabase/server';

const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function GET(request: Request, { params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  if (!uuid.test(token)) return NextResponse.json({ error: 'Table not found' }, { status: 404 });
  const tokenRequest = new Request(request.url, { headers: { 'x-table-token': token } });
  const { data, error } = await createRequestClient(tokenRequest)
    .from('tables')
    .select('table_number')
    .maybeSingle();
  if (error) return NextResponse.json({ error: error.message }, { status: 400 });
  if (!data) return NextResponse.json({ error: 'Table not found' }, { status: 404 });
  return NextResponse.json({ table_number: data.table_number });
}
