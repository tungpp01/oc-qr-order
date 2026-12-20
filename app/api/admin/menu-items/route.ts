import { NextResponse } from 'next/server';
import { requireAdmin } from '../../../../lib/supabase/server';

export async function GET(request: Request) {
  const s = await requireAdmin(request);
  if (!s) return NextResponse.json({ error: 'Admin authentication required' }, { status: 401 });
  const { data, error } = await s.from('menu_items').select('*,item_options(*)').order('created_at');
  return error ? NextResponse.json({ error: error.message }, { status: 400 }) : NextResponse.json(data);
}

export async function POST(request: Request) {
  const s = await requireAdmin(request);
  if (!s) return NextResponse.json({ error: 'Admin authentication required' }, { status: 401 });
  const b = await request.json();

  const saleUnit = b.sale_unit === 'weight' ? 'weight' : 'portion';
  if (b.sale_unit !== undefined && b.sale_unit !== 'portion' && b.sale_unit !== 'weight') {
    return NextResponse.json({ error: 'sale_unit must be portion or weight' }, { status: 400 });
  }

  if (typeof b.category_id !== 'string' || typeof b.name !== 'string') {
    return NextResponse.json({ error: 'Invalid menu item payload' }, { status: 400 });
  }

  let price = b.price;
  let pricePerKg: number | null = null;
  let minWeightG = 100;
  let stepG = 100;

  if (saleUnit === 'weight') {
    if (!Number.isInteger(b.price_per_kg) || b.price_per_kg < 0) {
      return NextResponse.json({ error: 'price_per_kg must be a non-negative integer for weight items' }, { status: 400 });
    }
    pricePerKg = b.price_per_kg;
    minWeightG = b.min_weight_g !== undefined ? b.min_weight_g : 100;
    stepG = b.step_g !== undefined ? b.step_g : 100;
    if (!Number.isInteger(minWeightG) || minWeightG <= 0 || !Number.isInteger(stepG) || stepG <= 0) {
      return NextResponse.json({ error: 'min_weight_g and step_g must be positive integers' }, { status: 400 });
    }
    if (!Number.isInteger(price) || price < 0) {
      price = Math.round((pricePerKg as number) / 10);
    }
  } else {
    if (!Number.isInteger(price) || price < 0) {
      return NextResponse.json({ error: 'Invalid menu item payload' }, { status: 400 });
    }
  }

  const { data, error } = await s
    .from('menu_items')
    .insert({
      category_id: b.category_id,
      name: b.name,
      description: typeof b.description === 'string' ? b.description : '',
      price,
      sale_unit: saleUnit,
      price_per_kg: pricePerKg,
      min_weight_g: minWeightG,
      step_g: stepG,
      image_url: typeof b.image_url === 'string' ? b.image_url : null,
      is_available: typeof b.is_available === 'boolean' ? b.is_available : true,
    })
    .select()
    .single();
  return error ? NextResponse.json({ error: error.message }, { status: 400 }) : NextResponse.json(data, { status: 201 });
}
