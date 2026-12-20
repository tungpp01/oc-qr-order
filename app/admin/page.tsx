'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import {
  AlertCircle,
  ArrowRight,
  BellRing,
  Check,
  CheckCircle2,
  ChefHat,
  Clock,
  DollarSign,
  QrCode,
  Receipt,
  RefreshCw,
  TrendingUp,
  UtensilsCrossed,
  XCircle,
} from 'lucide-react';
import { useAdminAuth } from '@/components/AdminGuard';
import { getBrowserSupabaseAuthClient } from '@/lib/admin-auth';
import {
  completeTableRequest,
  fetchAdminMenuItems,
  fetchAdminOrders,
  fetchAdminTableRequests,
  fetchAdminTablesQr,
  isMockEnabled,
  updateOrderStatus,
} from '@/lib/api-client';
import {
  ORDER_STATUS_META,
  VALID_NEXT_ORDER_STATUSES,
  formatElapsedMinutes,
  formatTime,
  formatVND,
} from '@/lib/format';
import { SHOP_NAME } from '@/lib/shop-config';
import type {
  AdminTableWithQr,
  MenuItem,
  OrderRecord,
  OrderStatus,
  TableRequestRecord,
} from '@/lib/types';

function isTodayLocal(isoString: string): boolean {
  try {
    const d = new Date(isoString);
    const now = new Date();
    return (
      d.getFullYear() === now.getFullYear() &&
      d.getMonth() === now.getMonth() &&
      d.getDate() === now.getDate()
    );
  } catch {
    return false;
  }
}

export default function AdminDashboardPage() {
  const { session } = useAdminAuth();

  const [orders, setOrders] = useState<OrderRecord[]>([]);
  const [requests, setRequests] = useState<TableRequestRecord[]>([]);
  const [menuItems, setMenuItems] = useState<MenuItem[]>([]);
  const [tables, setTables] = useState<AdminTableWithQr[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [lastSync, setLastSync] = useState<string | null>(null);
  const [realtimeLive, setRealtimeLive] = useState(false);
  const [orderFilter, setOrderFilter] = useState<'all' | 'active' | 'paid' | 'cancelled'>('all');

  const loadDashboard = useCallback(
    async (silent = false) => {
      if (!silent) setLoading(true);
      try {
        const [allOrders, openRequests, allMenu, allTables] = await Promise.all([
          fetchAdminOrders(session.accessToken, ['new', 'preparing', 'served', 'paid', 'cancelled']),
          fetchAdminTableRequests(session.accessToken, 'open'),
          fetchAdminMenuItems(session.accessToken),
          fetchAdminTablesQr(session.accessToken).catch(() => [] as AdminTableWithQr[]),
        ]);

        // Sort newest first for dashboard display
        const sortedOrders = [...allOrders].sort((a, b) =>
          b.created_at.localeCompare(a.created_at)
        );
        setOrders(sortedOrders);
        setRequests(openRequests);
        setMenuItems(allMenu);
        setTables(allTables);
        setError(null);
        setLastSync(new Date().toISOString());
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Không thể tải dữ liệu tổng quan.');
      } finally {
        if (!silent) setLoading(false);
      }
    },
    [session.accessToken]
  );

  useEffect(() => {
    loadDashboard(false);
  }, [loadDashboard]);

  // Realtime updates + 10s fallback polling
  useEffect(() => {
    const supabase = !isMockEnabled() ? getBrowserSupabaseAuthClient() : null;
    let channel: ReturnType<NonNullable<typeof supabase>['channel']> | null = null;

    if (supabase) {
      channel = supabase
        .channel('admin-dashboard-live')
        .on('postgres_changes', { event: '*', schema: 'public', table: 'orders' }, () => {
          loadDashboard(true);
        })
        .on('postgres_changes', { event: '*', schema: 'public', table: 'table_requests' }, () => {
          loadDashboard(true);
        })
        .subscribe((status) => {
          setRealtimeLive(status === 'SUBSCRIBED');
        });
    }

    const timer = setInterval(() => {
      if (document.visibilityState === 'visible') loadDashboard(true);
    }, 10000);

    return () => {
      clearInterval(timer);
      setRealtimeLive(false);
      if (supabase && channel) supabase.removeChannel(channel);
    };
  }, [loadDashboard]);

  const handleTransition = async (orderId: string, nextStatus: OrderStatus) => {
    let cancelReason: string | undefined;
    if (nextStatus === 'cancelled') {
      const input = window.prompt('Nhập lý do hủy đơn (bắt buộc):');
      if (!input || !input.trim()) return;
      cancelReason = input.trim();
    }
    setBusyId(orderId);
    setError(null);
    try {
      await updateOrderStatus(session.accessToken, orderId, nextStatus, cancelReason);
      await loadDashboard(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể cập nhật trạng thái đơn.');
    } finally {
      setBusyId(null);
    }
  };

  const handleCloseRequest = async (requestId: string) => {
    setBusyId(requestId);
    setError(null);
    try {
      await completeTableRequest(session.accessToken, requestId);
      await loadDashboard(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể đóng yêu cầu bàn.');
    } finally {
      setBusyId(null);
    }
  };

  // --- Computed Metrics ---
  const stats = useMemo(() => {
    const paidOrders = orders.filter((o) => o.status === 'paid');
    const paidToday = paidOrders.filter((o) => isTodayLocal(o.created_at));
    const activeOrders = orders.filter(
      (o) => o.status === 'new' || o.status === 'preparing' || o.status === 'served'
    );
    const cancelledOrders = orders.filter((o) => o.status === 'cancelled');

    const revenueToday = paidToday.reduce((s, o) => s + (o.total_amount ?? 0), 0);
    const revenueTotal = paidOrders.reduce((s, o) => s + (o.total_amount ?? 0), 0);
    const unpaidTotal = activeOrders.reduce((s, o) => s + (o.total_amount ?? 0), 0);

    const activeTableNums = new Set(
      activeOrders.map((o) => o.tables?.table_number).filter((n): n is number => n != null)
    );
    const availableDishes = menuItems.filter((m) => m.is_available).length;
    const unavailableDishes = menuItems.length - availableDishes;

    const byStatus: Record<OrderStatus, number> = {
      new: orders.filter((o) => o.status === 'new').length,
      preparing: orders.filter((o) => o.status === 'preparing').length,
      served: orders.filter((o) => o.status === 'served').length,
      paid: paidOrders.length,
      cancelled: cancelledOrders.length,
    };

    return {
      revenueToday,
      paidTodayCount: paidToday.length,
      revenueTotal,
      paidTotalCount: paidOrders.length,
      activeOrdersCount: activeOrders.length,
      unpaidTotal,
      occupiedTablesCount: activeTableNums.size,
      totalTablesCount: tables.length,
      availableDishes,
      unavailableDishes,
      totalDishes: menuItems.length,
      byStatus,
    };
  }, [orders, menuItems, tables]);

  // Top-selling dishes (non-cancelled orders)
  const topDishes = useMemo(() => {
    const map = new Map<string, { name: string; qty: number; revenue: number }>();
    for (const order of orders) {
      if (order.status === 'cancelled') continue;
      for (const oi of order.order_items ?? []) {
        const name = oi.menu_items?.name ?? 'Món ăn';
        const cur = map.get(name) ?? { name, qty: 0, revenue: 0 };
        cur.qty += oi.quantity;
        cur.revenue += oi.line_total ?? 0;
        map.set(name, cur);
      }
    }
    return [...map.values()].sort((a, b) => b.qty - a.qty || b.revenue - a.revenue).slice(0, 6);
  }, [orders]);

  // Per-table live status cards
  const tableCards = useMemo(() => {
    return tables.map((table) => {
      const tableActiveOrders = orders.filter(
        (o) =>
          o.tables?.table_number === table.table_number &&
          (o.status === 'new' || o.status === 'preparing' || o.status === 'served')
      );
      const tableReqs = requests.filter((r) => r.tables?.table_number === table.table_number);
      const unpaid = tableActiveOrders.reduce((s, o) => s + (o.total_amount ?? 0), 0);
      const hasNew = tableActiveOrders.some((o) => o.status === 'new');
      const hasPreparing = tableActiveOrders.some((o) => o.status === 'preparing');
      const servedOrder = tableActiveOrders.find((o) => o.status === 'served');

      return {
        table,
        activeOrders: tableActiveOrders,
        requests: tableReqs,
        unpaid,
        hasNew,
        hasPreparing,
        servedOrder,
      };
    });
  }, [tables, orders, requests]);

  const filteredOrders = useMemo(() => {
    if (orderFilter === 'active') {
      return orders.filter(
        (o) => o.status === 'new' || o.status === 'preparing' || o.status === 'served'
      );
    }
    if (orderFilter === 'paid') return orders.filter((o) => o.status === 'paid');
    if (orderFilter === 'cancelled') return orders.filter((o) => o.status === 'cancelled');
    return orders;
  }, [orders, orderFilter]);

  const maxDishQty = topDishes[0]?.qty || 1;

  return (
    <main className="max-w-[1600px] mx-auto px-4 sm:px-6 py-6 space-y-6">
      {/* Header bar */}
      <div className="bg-white rounded-2xl border border-stone-200 px-5 py-4 shadow-sm flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold text-stone-900">
            Bảng điều khiển tổng — {SHOP_NAME}
          </h1>
          <p className="text-sm text-stone-500 flex items-center gap-2 mt-0.5">
            <span className="inline-flex items-center gap-1.5 font-semibold text-herb-700">
              <span className="w-2.5 h-2.5 rounded-full bg-herb-600 animate-pulse" />
              {realtimeLive ? 'Realtime đang đồng bộ' : 'Tự động làm mới 10s'}
            </span>
            {lastSync && <span>• Cập nhật lúc {formatTime(lastSync)}</span>}
          </p>
        </div>

        <button
          type="button"
          onClick={() => loadDashboard(false)}
          disabled={loading}
          className="h-11 px-4 rounded-xl bg-stone-900 hover:bg-stone-800 text-white font-bold text-sm inline-flex items-center gap-2 transition"
        >
          <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          <span>Làm mới dữ liệu</span>
        </button>
      </div>

      {error && (
        <div className="rounded-2xl bg-red-50 border border-red-200 p-4 flex items-center gap-3 text-red-800 font-semibold text-sm">
          <AlertCircle className="w-5 h-5 shrink-0 text-red-600" />
          <span>{error}</span>
        </div>
      )}

      {/* 4 KPI Cards */}
      <section className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="bg-white rounded-2xl border border-stone-200 p-5 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-sm font-bold text-stone-500">Doanh thu hôm nay</span>
            <div className="w-10 h-10 rounded-xl bg-herb-100 text-herb-700 flex items-center justify-center">
              <DollarSign className="w-5 h-5" />
            </div>
          </div>
          <p className="text-3xl font-extrabold text-stone-900 mt-2 tracking-tight">
            {formatVND(stats.revenueToday)}
          </p>
          <p className="text-xs font-semibold text-stone-500 mt-1">
            {stats.paidTodayCount} đơn đã thanh toán • Tổng cộng: {formatVND(stats.revenueTotal)}
          </p>
        </div>

        <div className="bg-white rounded-2xl border border-stone-200 p-5 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-sm font-bold text-stone-500">Đơn đang phục vụ</span>
            <div className="w-10 h-10 rounded-xl bg-brand-100 text-brand-700 flex items-center justify-center">
              <ChefHat className="w-5 h-5" />
            </div>
          </div>
          <p className="text-3xl font-extrabold text-brand-700 mt-2 tracking-tight">
            {stats.activeOrdersCount} đơn
          </p>
          <p className="text-xs font-semibold text-stone-500 mt-1">
            Tạm tính chưa thu: <span className="text-stone-900">{formatVND(stats.unpaidTotal)}</span>
          </p>
        </div>

        <div className="bg-white rounded-2xl border border-stone-200 p-5 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-sm font-bold text-stone-500">Bàn & Yêu cầu gọi</span>
            <div
              className={`w-10 h-10 rounded-xl flex items-center justify-center ${
                requests.length > 0
                  ? 'bg-amber-100 text-amber-800 animate-pulse'
                  : 'bg-stone-100 text-stone-600'
              }`}
            >
              <BellRing className="w-5 h-5" />
            </div>
          </div>
          <p className="text-3xl font-extrabold text-stone-900 mt-2 tracking-tight">
            {stats.occupiedTablesCount}/{stats.totalTablesCount || '—'} bàn
          </p>
          <p className="text-xs font-semibold mt-1">
            {requests.length > 0 ? (
              <span className="text-amber-700">{requests.length} yêu cầu từ bàn đang chờ xử lý</span>
            ) : (
              <span className="text-stone-500">Không có bàn nào đang gọi</span>
            )}
          </p>
        </div>

        <div className="bg-white rounded-2xl border border-stone-200 p-5 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-sm font-bold text-stone-500">Thực đơn hiện tại</span>
            <div className="w-10 h-10 rounded-xl bg-amber-100 text-amber-800 flex items-center justify-center">
              <UtensilsCrossed className="w-5 h-5" />
            </div>
          </div>
          <p className="text-3xl font-extrabold text-stone-900 mt-2 tracking-tight">
            {stats.availableDishes}/{stats.totalDishes} món
          </p>
          <p className="text-xs font-semibold text-stone-500 mt-1">
            {stats.unavailableDishes > 0
              ? `${stats.unavailableDishes} món đang tạm hết hàng`
              : 'Tất cả món đều đang mở bán'}
          </p>
        </div>
      </section>

      {/* Quick Navigation Management Hub */}
      <section className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <Link
          href="/admin/kitchen"
          className="group bg-white hover:bg-brand-50/50 rounded-2xl border border-stone-200 hover:border-brand-300 p-4 shadow-sm transition flex items-center justify-between gap-3"
        >
          <div className="flex items-center gap-3.5">
            <div className="w-12 h-12 rounded-xl bg-brand-600 text-white flex items-center justify-center shrink-0">
              <ChefHat className="w-6 h-6" />
            </div>
            <div>
              <p className="text-base font-extrabold text-stone-900">Màn hình Bếp (KDS)</p>
              <p className="text-xs text-stone-500">
                {stats.byStatus.new} đơn mới • {stats.byStatus.preparing} đang làm • {requests.length} yêu cầu
              </p>
            </div>
          </div>
          <ArrowRight className="w-5 h-5 text-stone-400 group-hover:text-brand-600 group-hover:translate-x-0.5 transition" />
        </Link>

        <Link
          href="/admin/menu"
          className="group bg-white hover:bg-amber-50/50 rounded-2xl border border-stone-200 hover:border-amber-300 p-4 shadow-sm transition flex items-center justify-between gap-3"
        >
          <div className="flex items-center gap-3.5">
            <div className="w-12 h-12 rounded-xl bg-amber-500 text-stone-950 flex items-center justify-center shrink-0">
              <UtensilsCrossed className="w-6 h-6" />
            </div>
            <div>
              <p className="text-base font-extrabold text-stone-900">Chỉnh sửa Thực đơn</p>
              <p className="text-xs text-stone-500">
                Thêm/xóa món, đổi giá, tùy chọn, bật/tắt hết hàng
              </p>
            </div>
          </div>
          <ArrowRight className="w-5 h-5 text-stone-400 group-hover:text-amber-700 group-hover:translate-x-0.5 transition" />
        </Link>

        <Link
          href="/admin/tables"
          className="group bg-white hover:bg-herb-50/60 rounded-2xl border border-stone-200 hover:border-herb-600 p-4 shadow-sm transition flex items-center justify-between gap-3"
        >
          <div className="flex items-center gap-3.5">
            <div className="w-12 h-12 rounded-xl bg-herb-700 text-white flex items-center justify-center shrink-0">
              <QrCode className="w-6 h-6" />
            </div>
            <div>
              <p className="text-base font-extrabold text-stone-900">Bàn & In mã QR</p>
              <p className="text-xs text-stone-500">
                {stats.totalTablesCount} bàn • Xoay token, tải PNG, in lưới A4
              </p>
            </div>
          </div>
          <ArrowRight className="w-5 h-5 text-stone-400 group-hover:text-herb-700 group-hover:translate-x-0.5 transition" />
        </Link>
      </section>

      {/* Open Table Requests Alert Strip */}
      {requests.length > 0 && (
        <section className="bg-amber-50 border-2 border-amber-300 rounded-2xl p-4 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-extrabold text-amber-950 flex items-center gap-2">
              <BellRing className="w-5 h-5 text-amber-700" />
              <span>Yêu cầu từ bàn đang chờ ({requests.length})</span>
            </h2>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
            {requests.map((req) => (
              <div
                key={req.id}
                className="bg-white rounded-xl border border-amber-200 p-3.5 flex items-center justify-between gap-3 shadow-sm"
              >
                <div className="min-w-0">
                  <p className="text-base font-extrabold text-stone-900">
                    Bàn {String(req.tables?.table_number ?? '?').padStart(2, '0')} •{' '}
                    <span className={req.type === 'request_payment' ? 'text-herb-700' : 'text-amber-700'}>
                      {req.type === 'request_payment' ? 'Thanh toán' : 'Gọi NV'}
                    </span>
                  </p>
                  {req.note && <p className="text-xs font-semibold text-stone-700 mt-0.5">{req.note}</p>}
                  <p className="text-[11px] text-stone-500 mt-0.5">{formatElapsedMinutes(req.created_at)}</p>
                </div>
                <button
                  type="button"
                  disabled={busyId === req.id}
                  onClick={() => handleCloseRequest(req.id)}
                  className="h-10 px-3.5 rounded-xl bg-stone-900 hover:bg-stone-800 text-white font-bold text-xs inline-flex items-center gap-1 shrink-0"
                >
                  <Check className="w-4 h-4" />
                  <span>Xong</span>
                </button>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Middle Section: Live Table Map + Top Selling Dishes */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* Live Table Map */}
        <section className="xl:col-span-8 bg-white rounded-2xl border border-stone-200 p-5 shadow-sm space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-lg font-extrabold text-stone-900">Sơ đồ bàn trực tiếp</h2>
              <p className="text-xs text-stone-500">
                Theo dõi bàn trống, bàn đang ăn và bấm thu tiền nhanh
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2 text-xs font-bold">
              <span className="inline-flex items-center gap-1 text-stone-500">
                <span className="w-2.5 h-2.5 rounded-full bg-stone-300" /> Trống
              </span>
              <span className="inline-flex items-center gap-1 text-brand-700">
                <span className="w-2.5 h-2.5 rounded-full bg-brand-500" /> Đang làm
              </span>
              <span className="inline-flex items-center gap-1 text-herb-700">
                <span className="w-2.5 h-2.5 rounded-full bg-herb-600" /> Chờ thanh toán
              </span>
            </div>
          </div>

          {tableCards.length === 0 ? (
            <p className="text-sm text-stone-500 py-6 text-center">Chưa có danh sách bàn.</p>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
              {tableCards.map(({ table, activeOrders, requests: tReqs, unpaid, hasNew, hasPreparing, servedOrder }) => {
                const isOccupied = activeOrders.length > 0;
                const hasCall = tReqs.length > 0;
                const cardStyle = hasCall
                  ? 'border-amber-500 bg-amber-50/70'
                  : hasNew || hasPreparing
                    ? 'border-brand-400 bg-brand-50/60'
                    : servedOrder
                      ? 'border-herb-600 bg-herb-50/60'
                      : 'border-stone-200 bg-stone-50/60';

                return (
                  <div
                    key={table.id}
                    className={`rounded-2xl border-2 p-3.5 flex flex-col justify-between gap-2 transition ${cardStyle}`}
                  >
                    <div className="flex items-center justify-between gap-1">
                      <span className="text-lg font-extrabold text-stone-900">
                        Bàn {String(table.table_number).padStart(2, '0')}
                      </span>
                      {hasCall && <BellRing className="w-4 h-4 text-amber-700 animate-bounce" />}
                    </div>

                    {isOccupied ? (
                      <div>
                        <p className="text-base font-extrabold text-brand-700">{formatVND(unpaid)}</p>
                        <p className="text-[11px] font-semibold text-stone-600">
                          {activeOrders.length} đợt gọi
                        </p>
                      </div>
                    ) : (
                      <p className="text-xs font-semibold text-stone-400">Bàn trống</p>
                    )}

                    {servedOrder && !hasNew && !hasPreparing && (
                      <button
                        type="button"
                        disabled={busyId === servedOrder.id}
                        onClick={() => handleTransition(servedOrder.id, 'paid')}
                        className="mt-1 w-full h-8 rounded-lg bg-herb-700 hover:bg-herb-600 text-white font-bold text-xs inline-flex items-center justify-center gap-1"
                      >
                        <Receipt className="w-3.5 h-3.5" />
                        <span>Thu tiền</span>
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </section>

        {/* Top Selling Dishes + Order Status Breakdown */}
        <section className="xl:col-span-4 space-y-5">
          <div className="bg-white rounded-2xl border border-stone-200 p-5 shadow-sm space-y-4">
            <h2 className="text-lg font-extrabold text-stone-900 flex items-center gap-2">
              <TrendingUp className="w-5 h-5 text-brand-600" />
              <span>Top món bán chạy</span>
            </h2>

            {topDishes.length === 0 ? (
              <p className="text-sm text-stone-500 py-4 text-center">Chưa có dữ liệu gọi món.</p>
            ) : (
              <div className="space-y-3">
                {topDishes.map((dish) => {
                  const pct = Math.max(8, Math.round((dish.qty / maxDishQty) * 100));
                  return (
                    <div key={dish.name} className="space-y-1">
                      <div className="flex items-center justify-between text-sm gap-2">
                        <span className="font-bold text-stone-900 truncate">{dish.name}</span>
                        <span className="font-extrabold text-brand-700 shrink-0">
                          {dish.qty} phần • {formatVND(dish.revenue)}
                        </span>
                      </div>
                      <div className="h-2.5 rounded-full bg-stone-100 overflow-hidden">
                        <div
                          className="h-full rounded-full bg-gradient-to-r from-brand-500 to-amber-500"
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          <div className="bg-white rounded-2xl border border-stone-200 p-5 shadow-sm space-y-3">
            <h2 className="text-base font-extrabold text-stone-900">Phân bổ trạng thái đơn</h2>
            <div className="grid grid-cols-2 gap-2.5 text-sm">
              {(['new', 'preparing', 'served', 'paid', 'cancelled'] as OrderStatus[]).map((st) => (
                <div
                  key={st}
                  className="rounded-xl border border-stone-200 bg-stone-50 px-3 py-2 flex items-center justify-between"
                >
                  <span className="font-semibold text-stone-600">{ORDER_STATUS_META[st].label}</span>
                  <span className="font-extrabold text-stone-900">{stats.byStatus[st]}</span>
                </div>
              ))}
            </div>
          </div>
        </section>
      </div>

      {/* Recent Orders Table */}
      <section className="bg-white rounded-2xl border border-stone-200 shadow-sm overflow-hidden">
        <div className="px-5 py-4 border-b border-stone-200 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-extrabold text-stone-900">Danh sách đơn hàng gần đây</h2>
            <p className="text-xs text-stone-500">Tổng {filteredOrders.length} đơn</p>
          </div>

          <div className="flex items-center gap-1.5 bg-stone-100 p-1 rounded-xl text-xs font-bold">
            {[
              { key: 'all', label: 'Tất cả' },
              { key: 'active', label: 'Đang phục vụ' },
              { key: 'paid', label: 'Đã thanh toán' },
              { key: 'cancelled', label: 'Đã hủy' },
            ].map((tab) => (
              <button
                key={tab.key}
                type="button"
                onClick={() => setOrderFilter(tab.key as typeof orderFilter)}
                className={`px-3 py-1.5 rounded-lg transition ${
                  orderFilter === tab.key
                    ? 'bg-white text-stone-900 shadow-sm'
                    : 'text-stone-600 hover:text-stone-900'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        {filteredOrders.length === 0 ? (
          <div className="p-8 text-center text-stone-500 text-sm font-semibold">
            Không có đơn hàng nào trong bộ lọc này.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-stone-50 border-b border-stone-200 text-xs font-bold text-stone-500 uppercase">
                  <th className="px-5 py-3">Bàn / Thời gian</th>
                  <th className="px-5 py-3">Các món đã gọi</th>
                  <th className="px-5 py-3">Tổng tiền</th>
                  <th className="px-5 py-3">Trạng thái</th>
                  <th className="px-5 py-3 text-right">Thao tác nhanh</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-200 text-sm">
                {filteredOrders.slice(0, 20).map((order) => {
                  const meta = ORDER_STATUS_META[order.status];
                  const nextSteps = VALID_NEXT_ORDER_STATUSES[order.status];
                  const isBusy = busyId === order.id;
                  return (
                    <tr key={order.id} className="hover:bg-stone-50/70">
                      <td className="px-5 py-3.5 whitespace-nowrap">
                        <p className="font-extrabold text-stone-900">
                          Bàn {String(order.tables?.table_number ?? '?').padStart(2, '0')}
                        </p>
                        <p className="text-xs text-stone-500 flex items-center gap-1 mt-0.5">
                          <Clock className="w-3 h-3" />
                          {formatTime(order.created_at)}
                        </p>
                      </td>
                      <td className="px-5 py-3.5 max-w-md">
                        <div className="space-y-0.5">
                          {(order.order_items ?? []).map((oi, idx) => (
                            <p key={oi.id ?? idx} className="text-stone-800 font-medium">
                              <span className="font-extrabold text-brand-700">{oi.quantity}×</span>{' '}
                              {oi.menu_items?.name ?? 'Món ăn'}
                              {oi.note ? (
                                <span className="text-xs text-stone-500 italic"> ({oi.note})</span>
                              ) : null}
                            </p>
                          ))}
                        </div>
                      </td>
                      <td className="px-5 py-3.5 whitespace-nowrap font-extrabold text-brand-700">
                        {order.total_amount != null ? formatVND(order.total_amount) : '—'}
                      </td>
                      <td className="px-5 py-3.5 whitespace-nowrap">
                        <span
                          className={`inline-flex items-center px-2.5 py-1 rounded-full text-xs font-extrabold border ${meta.badgeClass}`}
                        >
                          {meta.label}
                        </span>
                      </td>
                      <td className="px-5 py-3.5 whitespace-nowrap text-right">
                        <div className="inline-flex items-center gap-1.5">
                          {nextSteps.includes('preparing') && (
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => handleTransition(order.id, 'preparing')}
                              className="h-8 px-3 rounded-lg bg-brand-600 hover:bg-brand-700 text-white font-bold text-xs inline-flex items-center gap-1"
                            >
                              <ChefHat className="w-3.5 h-3.5" />
                              <span>Nhận làm</span>
                            </button>
                          )}
                          {nextSteps.includes('served') && (
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => handleTransition(order.id, 'served')}
                              className="h-8 px-3 rounded-lg bg-herb-700 hover:bg-herb-600 text-white font-bold text-xs inline-flex items-center gap-1"
                            >
                              <CheckCircle2 className="w-3.5 h-3.5" />
                              <span>Đã lên món</span>
                            </button>
                          )}
                          {nextSteps.includes('paid') && (
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => handleTransition(order.id, 'paid')}
                              className="h-8 px-3 rounded-lg bg-stone-900 hover:bg-stone-800 text-white font-bold text-xs inline-flex items-center gap-1"
                            >
                              <Receipt className="w-3.5 h-3.5" />
                              <span>Đã thanh toán</span>
                            </button>
                          )}
                          {nextSteps.includes('cancelled') && (
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => handleTransition(order.id, 'cancelled')}
                              className="h-8 px-2.5 rounded-lg bg-white hover:bg-red-50 border border-red-200 text-red-700 font-bold text-xs inline-flex items-center gap-1"
                            >
                              <XCircle className="w-3.5 h-3.5" />
                              <span>Hủy</span>
                            </button>
                          )}
                          {nextSteps.length === 0 && (
                            <span className="text-xs text-stone-400 font-medium">Hoàn tất</span>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </main>
  );
}
