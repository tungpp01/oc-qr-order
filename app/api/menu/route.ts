import { createClient } from '@supabase/supabase-js';
import { NextResponse } from 'next/server';

export async function GET() {
  const supabase = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!);
  const { data, error } = await supabase
    .from('categories')
    .select(
      'id,name,sort_order,menu_items(id,name,description,price,sale_unit,price_per_kg,min_weight_g,step_g,image_url,is_available,item_options(id,name,option_group,price_delta))'
    )
    .order('sort_order');
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json(data);
}
