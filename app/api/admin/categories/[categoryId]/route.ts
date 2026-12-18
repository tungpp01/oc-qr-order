import { NextResponse } from 'next/server'; import { requireAdmin } from '../../../../../lib/supabase/server';
export async function PATCH(request: Request, { params }: { params: Promise<{ categoryId: string }> }) {
  const s = await requireAdmin(request); if (!s) return NextResponse.json({ error: 'Admin authentication required' }, { status: 401 }); const b = await request.json(); const { categoryId } = await params;
  if ((b.name !== undefined && typeof b.name !== 'string') || (b.sort_order !== undefined && !Number.isInteger(b.sort_order))) return NextResponse.json({ error: 'Invalid category payload' }, { status: 400 });
  const { data, error } = await s.from('categories').update({ name: b.name, sort_order: b.sort_order }).eq('id', categoryId).select().single(); return error ? NextResponse.json({ error: error.message }, { status: 400 }) : NextResponse.json(data);
}
export async function DELETE(request: Request, { params }: { params: Promise<{ categoryId: string }> }) { const s = await requireAdmin(request); if (!s) return NextResponse.json({ error: 'Admin authentication required' }, { status: 401 }); const { categoryId } = await params; const { error } = await s.from('categories').delete().eq('id', categoryId); return error ? NextResponse.json({ error: error.message }, { status: 400 }) : new NextResponse(null, { status: 204 }); }
