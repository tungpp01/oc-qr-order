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

type BillItemSnapshot = {
  menu_item_id?: string;
  name?: string;
  quantity?: number;
  line_total?: number;
};

type RawPaidBill = {
  id: string;
  total: number;
  paid_method: 'cash' | 'transfer' | null;
  paid_at: string | null;
  created_at: string;
  items_snapshot?: BillItemSnapshot[];
};

type RawOrderSummary = {
  id: string;
  status: string;
};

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

  const [billsRes, ordersRes] = await Promise.all([
    supabase
      .from('bills')
      .select('id,total,paid_method,paid_at,created_at,items_snapshot')
      .eq('status', 'paid')
      .gte('paid_at', startIso)
      .lte('paid_at', endIso)
      .order('paid_at', { ascending: true }),
    supabase
      .from('orders')
      .select('id,status')
      .gte('created_at', startIso)
      .lte('created_at', endIso),
  ]);

  if (billsRes.error) return NextResponse.json({ error: billsRes.error.message }, { status: 400 });
  if (ordersRes.error) return NextResponse.json({ error: ordersRes.error.message }, { status: 400 });

  const paidBills = (billsRes.data ?? []) as RawPaidBill[];
  const dayOrders = (ordersRes.data ?? []) as RawOrderSummary[];

  let totalRevenue = 0;
  let cashRevenue = 0;
  let transferRevenue = 0;
  let cashBillCount = 0;
  let transferBillCount = 0;

  const hourly = Array.from({ length: 24 }, (_, hour) => ({
    hour,
    revenue: 0,
    order_count: 0,
    bill_count: 0,
  }));

  const itemAgg = new Map<string, { menu_item_id: string; name: string; quantity: number; revenue: number }>();

  for (const bill of paidBills) {
    const amount = bill.total ?? 0;
    totalRevenue += amount;
    if (bill.paid_method === 'cash') {
      cashRevenue += amount;
      cashBillCount += 1;
    } else if (bill.paid_method === 'transfer') {
      transferRevenue += amount;
      transferBillCount += 1;
    }

    const ts = bill.paid_at || bill.created_at;
    const hour = getHoChiMinhHour(ts);
    if (hour >= 0 && hour < 24) {
      hourly[hour].revenue += amount;
      hourly[hour].order_count += 1;
      hourly[hour].bill_count += 1;
    }

    for (const item of Array.isArray(bill.items_snapshot) ? bill.items_snapshot : []) {
      const key = item.menu_item_id || item.name || 'unknown';
      const existing = itemAgg.get(key) ?? {
        menu_item_id: item.menu_item_id || key,
        name: item.name || 'Món ăn',
        quantity: 0,
        revenue: 0,
      };
      existing.quantity += item.quantity ?? 0;
      existing.revenue += item.line_total ?? 0;
      itemAgg.set(key, existing);
    }
  }

  const paidOrderCount = dayOrders.filter((o) => o.status === 'paid').length;
  const cancelledOrderCount = dayOrders.filter((o) => o.status === 'cancelled').length;

  const topItems = [...itemAgg.values()]
    .sort((a, b) => b.quantity - a.quantity || b.revenue - a.revenue)
    .slice(0, 10);

  return NextResponse.json({
    date: rawDate,
    timezone: 'Asia/Ho_Chi_Minh',
    total_revenue: totalRevenue,
    cash_revenue: cashRevenue,
    transfer_revenue: transferRevenue,
    paid_bill_count: paidBills.length,
    cash_bill_count: cashBillCount,
    transfer_bill_count: transferBillCount,
    paid_order_count: paidOrderCount,
    total_order_count: dayOrders.length,
    cancelled_order_count: cancelledOrderCount,
    top_items: topItems,
    hourly_revenue: hourly,
  });
}
