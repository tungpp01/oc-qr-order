import { NextResponse } from 'next/server';
import { requireAdmin } from '../../../../lib/supabase/server';

export async function GET(request: Request) {
  const supabase = await requireAdmin(request); if (!supabase) return NextResponse.json({ error: 'Admin authentication required' }, { status: 401 });
  const { data, error } = await supabase.from('categories').select('*').order('sort_order');
  return error ? NextResponse.json({ error: error.message }, { status: 400 }) : NextResponse.json(data);
}
export async function POST(request: Request) {
  const supabase = await requireAdmin(request); if (!supabase) return NextResponse.json({ error: 'Admin authentication required' }, { status: 401 });
  const body = await request.json();
  if (typeof body.name !== 'string' || !Number.isInteger(body.sort_order)) return NextResponse.json({ error: 'name and sort_order are required' }, { status: 400 });
  const { data, error } = await supabase.from('categories').insert({ name: body.name, sort_order: body.sort_order }).select().single();
  return error ? NextResponse.json({ error: error.message }, { status: 400 }) : NextResponse.json(data, { status: 201 });
}
