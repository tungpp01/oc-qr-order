import { NextResponse } from 'next/server';
import { requireAdmin } from '../../../../../lib/supabase/server';

export async function GET(request: Request) {
  const supabase = await requireAdmin(request);
  if (!supabase) return NextResponse.json({ error: 'Admin authentication required' }, { status: 401 });
  const baseUrl = process.env.BASE_URL?.replace(/\/$/, '');
  if (!baseUrl) return NextResponse.json({ error: 'BASE_URL is not configured' }, { status: 500 });
  const { data, error } = await supabase.from('tables').select('id,table_number,token').order('table_number');
  if (error) return NextResponse.json({ error: error.message }, { status: 400 });
  return NextResponse.json(data.map((table) => ({ ...table, url: `${baseUrl}/b/${table.token}` })));
}
