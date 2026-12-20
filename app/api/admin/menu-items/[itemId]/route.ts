import { NextResponse } from 'next/server';
import { requireAdmin } from '../../../../../lib/supabase/server';

export async function PATCH(request: Request, { params }: { params: Promise<{ itemId: string }> }) {
  const s = await requireAdmin(request);
  if (!s) return NextResponse.json({ error: 'Admin authentication required' }, { status: 401 });
  const b = await request.json();
  const { itemId } = await params;

  if (
    (b.price !== undefined && (!Number.isInteger(b.price) || b.price < 0)) ||
    (b.is_available !== undefined && typeof b.is_available !== 'boolean') ||
    (b.sale_unit !== undefined && b.sale_unit !== 'portion' && b.sale_unit !== 'weight') ||
    (b.price_per_kg !== undefined && b.price_per_kg !== null && (!Number.isInteger(b.price_per_kg) || b.price_per_kg < 0)) ||
    (b.min_weight_g !== undefined && (!Number.isInteger(b.min_weight_g) || b.min_weight_g <= 0)) ||
    (b.step_g !== undefined && (!Number.isInteger(b.step_g) || b.step_g <= 0))
  ) {
    return NextResponse.json({ error: 'Invalid menu item payload' }, { status: 400 });
  }

  const changes: Record<string, unknown> = {};
  if (b.category_id !== undefined) changes.category_id = b.category_id;
  if (b.name !== undefined) changes.name = b.name;
  if (b.description !== undefined) changes.description = b.description;
  if (b.price !== undefined) changes.price = b.price;
  if (b.sale_unit !== undefined) changes.sale_unit = b.sale_unit;
  if (b.price_per_kg !== undefined) changes.price_per_kg = b.price_per_kg;
  if (b.min_weight_g !== undefined) changes.min_weight_g = b.min_weight_g;
  if (b.step_g !== undefined) changes.step_g = b.step_g;
  if (b.image_url !== undefined) changes.image_url = b.image_url;
  if (b.is_available !== undefined) changes.is_available = b.is_available;

  if (b.sale_unit === 'weight' && b.price === undefined && typeof b.price_per_kg === 'number') {
    changes.price = Math.round(b.price_per_kg / 10);
  }
  if (b.sale_unit === 'portion' && b.price_per_kg === undefined) {
    changes.price_per_kg = null;
  }

  const { data, error } = await s.from('menu_items').update(changes).eq('id', itemId).select().single();
  return error ? NextResponse.json({ error: error.message }, { status: 400 }) : NextResponse.json(data);
}

export async function DELETE(request: Request, { params }: { params: Promise<{ itemId: string }> }) {
  const s = await requireAdmin(request);
  if (!s) return NextResponse.json({ error: 'Admin authentication required' }, { status: 401 });
  const { itemId } = await params;
  const { error } = await s.from('menu_items').delete().eq('id', itemId);
  return error ? NextResponse.json({ error: error.message }, { status: 400 }) : new NextResponse(null, { status: 204 });
}
