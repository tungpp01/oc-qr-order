import { NextResponse } from 'next/server';
import { requireAdmin } from '../../../../lib/supabase/server';

export async function PATCH(request: Request) {
  const supabase = await requireAdmin(request);
  if (!supabase) {
    return NextResponse.json({ error: 'Admin authentication required' }, { status: 401 });
  }
  let body: { ordering_enabled?: unknown };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON' }, { status: 400 });
  }
  if (typeof body.ordering_enabled !== 'boolean') {
    return NextResponse.json({ error: 'ordering_enabled must be a boolean' }, { status: 400 });
  }

  const { data, error } = await supabase
    .from('settings')
    .update({ ordering_enabled: body.ordering_enabled, updated_at: new Date().toISOString() })
    .eq('id', 1)
    .select('ordering_enabled,updated_at')
    .single();
  if (error) return NextResponse.json({ error: error.message }, { status: 400 });
  return NextResponse.json(data);
}
