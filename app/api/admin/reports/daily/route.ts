import { NextResponse } from 'next/server';
import { requireAdmin } from '../../../../../lib/supabase/server';

const dateRe = /^\d{4}-\d{2}-\d{2}$/;

function todayHoChiMinh(): string {
  const now = new Date();
  const hcm = new Date(now.getTime() + 7 * 60 * 60 * 1000);
  return hcm.toISOString().slice(0, 10);
}

function getHoChiMinhHour(isoString: string): number {
  const d = new Date(isoString);
  const hcmMs = d.getTime() + 7 * 60 * 60 * 1000;
  return new Date(hcmMs).getUTCHours();
}

export async function GET(request: Request) {
  const supabase = await requireAdmin(request);
  if (!supabase) {
    return NextResponse.json({ error: 'Admin authentication required' }, { status: 401 });
  }

  const rawDate = new URL(request.url).searchParams.get('date') || todayHoChiMinh();
  if (!dateRe.test(rawDate)) {
    return NextResponse.json({ error: 'date must be in YYYY-MM-DD format' }, { status: 400 });
  }

  // Asia/Ho_Chi_Minh is fixed UTC+07:00 year-round (no DST)
  const startIso = new Date(`${rawDate}T00:00:00+07:00`).toISOString();
  const endIso = new Date(`${rawDate}T23:59:59.999+07:00`).toISOString();

  const { data, error } = await supabase
    .from('orders')
    .select('id,status,total_amount,created_at,order_items(menu_item_id,quantity,line_total,menu_items(name))')
    .gte('created_at', startIso)
    .lte('created_at', endIso)
    .order('created_at', { ascending: true });

  if (error) return NextResponse.json({ error: error.message }, { status: 400 });

  type RawOrder = {
    id: string;
    status: string;
    total_amount: number | null;
    created_at: string;
    order_items?: Array<{
      menu_item_id: string;
      quantity: number;
      line_total: number | null;
      menu_items?: { name: string } | { name: string }[] | null;
    }>;
  };

  const orders = (data ?? []) as RawOrder[];
  let totalRevenue = 0;
  let paidOrderCount = 0;
  let cancelledOrderCount = 0;

  const hourly = Array.from({ length: 24 }, (_, hour) => ({
    hour,
    revenue: 0,
    order_count: 0,
  }));

  const itemAgg = new Map<string, { menu_item_id: string; name: string; quantity: number; revenue: number }>();

  for (const order of orders) {
    if (order.status === 'cancelled') {
      cancelledOrderCount += 1;
      continue;
    }
    if (order.status === 'paid') {
      const amount = order.total_amount ?? 0;
      totalRevenue += amount;
      paidOrderCount += 1;

      const hour = getHoChiMinhHour(order.created_at);
      if (hour >= 0 && hour < 24) {
        hourly[hour].revenue += amount;
        hourly[hour].order_count += 1;
      }

      for (const oi of order.order_items ?? []) {
        const joined = oi.menu_items;
        const name = Array.isArray(joined) ? (joined[0]?.name ?? 'Món ăn') : (joined?.name ?? 'Món ăn');
        const existing = itemAgg.get(oi.menu_item_id) ?? {
          menu_item_id: oi.menu_item_id,
          name,
          quantity: 0,
          revenue: 0,
        };
        existing.quantity += oi.quantity;
        existing.revenue += oi.line_total ?? 0;
        itemAgg.set(oi.menu_item_id, existing);
      }
    }
  }

  const topItems = [...itemAgg.values()]
    .sort((a, b) => b.quantity - a.quantity || b.revenue - a.revenue)
    .slice(0, 10);

  return NextResponse.json({
    date: rawDate,
    timezone: 'Asia/Ho_Chi_Minh',
    total_revenue: totalRevenue,
    paid_order_count: paidOrderCount,
    total_order_count: orders.length,
    cancelled_order_count: cancelledOrderCount,
    top_items: topItems,
    hourly_revenue: hourly,
  });
}
