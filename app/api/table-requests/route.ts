import { NextResponse } from 'next/server';
import { createRequestClient, hasValidTableToken } from '../../../lib/supabase/server';

const types = ['call_staff', 'request_payment'];

export async function POST(request: Request) {
  if (!hasValidTableToken(request)) return NextResponse.json({ error: 'Invalid table token' }, { status: 401 });
  let body: { type?: string; note?: unknown };
  try { body = await request.json(); } catch { return NextResponse.json({ error: 'Invalid JSON' }, { status: 400 }); }
  if (!body.type || !types.includes(body.type)) return NextResponse.json({ error: 'Invalid request type' }, { status: 400 });
  if (body.note !== undefined && typeof body.note !== 'string') return NextResponse.json({ error: 'note must be a string' }, { status: 400 });
  const note = typeof body.note === 'string' ? body.note.trim() : '';
  if (note.length > 100) return NextResponse.json({ error: 'note must be at most 100 characters' }, { status: 400 });
  const supabase = createRequestClient(request);
  const { data: table, error: tableError } = await supabase.from('tables').select('id').single();
  if (tableError || !table) return NextResponse.json({ error: 'Invalid table token' }, { status: 401 });
  const { data, error } = await supabase.from('table_requests').insert({ table_id: table.id, type: body.type, note }).select().single();
  if (error) return NextResponse.json({ error: error.message }, { status: 400 });
  return NextResponse.json(data, { status: 201 });
}
