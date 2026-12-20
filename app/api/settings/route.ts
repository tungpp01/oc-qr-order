import { createClient } from '@supabase/supabase-js';
import { NextResponse } from 'next/server';

export async function GET() {
  const supabase = createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
  );
  const { data, error } = await supabase
    .from('settings')
    .select('ordering_enabled,service_fee_percent,updated_at')
    .eq('id', 1)
    .maybeSingle();

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({
    ordering_enabled: data?.ordering_enabled ?? true,
    service_fee_percent: data?.service_fee_percent ?? 0,
    updated_at: data?.updated_at ?? null,
  });
}
