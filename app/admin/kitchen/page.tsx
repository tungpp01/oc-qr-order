'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  BellRing,
  Check,
  CheckCircle2,
  ChefHat,
  Clock,
  Receipt,
  RefreshCw,
  Volume2,
  VolumeX,
  XCircle,
} from 'lucide-react';
import { useAdminAuth } from '@/components/AdminGuard';
import {
  completeTableRequest,
  fetchAdminOrders,
  fetchAdminTableRequests,
  isMockEnabled,
  updateOrderStatus,
} from '@/lib/api-client';
import { getBrowserSupabaseAuthClient } from '@/lib/admin-auth';
import {
  VALID_NEXT_ORDER_STATUSES,
  formatElapsedMinutes,
  formatTime,
  formatVND,
} from '@/lib/format';
import type { OrderRecord, OrderStatus, TableRequestRecord } from '@/lib/types';

function playKitchenChime() {
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const now = ctx.currentTime;

    const notes = [880, 1174.66]; // A5 -> D6 crisp kitchen ting
    notes.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now + idx * 0.14);
      gain.gain.setValueAtTime(0.001, now + idx * 0.14);
      gain.gain.exponentialRampToValueAtTime(0.28, now + idx * 0.14 + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.14 + 0.35);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + idx * 0.14);
      osc.stop(now + idx * 0.14 + 0.38);
    });
  } catch {
    // Browser autoplay policy may block until user interacts
  }
}

export default function AdminKitchenPage() {
  const { session } = useAdminAuth();
  const [orders, setOrders] = useState<OrderRecord[]>([]);
  const [requests, setRequests] = useState<TableRequestRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [realtimeLive, setRealtimeLive] = useState(false);
  const [lastSync, setLastSync] = useState<string | null>(null);

  const knownOrderIdsRef = useRef<Set<string>>(new Set());
  const hasLoadedOnceRef = useRef(false);

  const loadKitchenData = useCallback(
    async (silent = false) => {
      if (!silent) setLoading(true);
      try {
        const [orderList, reqList] = await Promise.all([
          fetchAdminOrders(session.accessToken, ['new', 'preparing', 'served']),
          fetchAdminTableRequests(session.accessToken, 'open'),
        ]);

        // Trigger chime when a brand new 'new' order arrives after initial load
        if (hasLoadedOnceRef.current && soundEnabled) {
          const hasNewOrder = orderList.some(
            (o) => o.status === 'new' && !knownOrderIdsRef.current.has(o.id)
          );
          if (hasNewOrder) {
            playKitchenChime();
          }
        }
        knownOrderIdsRef.current = new Set(orderList.map((o) => o.id));
        hasLoadedOnceRef.current = true;

        setOrders(orderList);
        setRequests(reqList);
        setError(null);
        setLastSync(new Date().toISOString());
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Không thể tải dữ liệu bếp.');
      } finally {
        if (!silent) setLoading(false);
      }
    },
    [session.accessToken, soundEnabled]
  );

  useEffect(() => {
    loadKitchenData(false);
  }, [loadKitchenData]);

  // Realtime subscription to public.orders and public.table_requests + 5s polling fallback
  useEffect(() => {
    const supabase = !isMockEnabled() ? getBrowserSupabaseAuthClient() : null;
    let channel: ReturnType<NonNullable<typeof supabase>['channel']> | null = null;

    if (supabase) {
      channel = supabase
        .channel('admin-kitchen-live')
        .on('postgres_changes', { event: '*', schema: 'public', table: 'orders' }, () => {
          loadKitchenData(true);
        })
        .on(
          'postgres_changes',
          { event: '*', schema: 'public', table: 'table_requests' },
          () => {
            loadKitchenData(true);
          }
        )
        .subscribe((status) => {
          setRealtimeLive(status === 'SUBSCRIBED');
        });
    }

    const interval = setInterval(() => {
      if (document.visibilityState === 'visible') {
        loadKitchenData(true);
      }
    }, 5000);

    return () => {
      clearInterval(interval);
      setRealtimeLive(false);
      if (supabase && channel) {
        supabase.removeChannel(channel);
      }
    };
  }, [loadKitchenData]);

  const handleTransitionOrder = async (orderId: string, nextStatus: OrderStatus) => {
    setBusyId(orderId);
    setError(null);
    try {
      await updateOrderStatus(session.accessToken, orderId, nextStatus);
      await loadKitchenData(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể cập nhật trạng thái đơn.');
    } finally {
      setBusyId(null);
    }
  };

  const handleCompleteRequest = async (requestId: string) => {
    setBusyId(requestId);
    setError(null);
    try {
      await completeTableRequest(session.accessToken, requestId);
      await loadKitchenData(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể hoàn tất yêu cầu từ bàn.');
    } finally {
      setBusyId(null);
    }
  };

  const newOrders = orders.filter((o) => o.status === 'new');
  const preparingOrders = orders.filter((o) => o.status === 'preparing');
  const servedOrders = orders.filter((o) => o.status === 'served');

  const renderOrderCard = (order: OrderRecord) => {
    const validNext = VALID_NEXT_ORDER_STATUSES[order.status] ?? [];
    const primaryNext: OrderStatus | null =
      order.status === 'new'
        ? validNext.includes('preparing')
          ? 'preparing'
          : null
        : order.status === 'preparing'
          ? validNext.includes('served')
            ? 'served'
            : null
          : null;
    const canCancel = validNext.includes('cancelled');
    const isBusy = busyId === order.id;

    return (
      <article
        key={order.id}
        className={`bg-white rounded-2xl border-2 shadow-sm overflow-hidden flex flex-col ${
          order.status === 'new' ? 'border-brand-500' : 'border-amber-400'
        }`}
      >
        {/* Ticket header */}
        <div
          className={`px-4 py-3 flex items-center justify-between gap-2 ${
            order.status === 'new'
              ? 'bg-brand-600 text-white'
              : 'bg-amber-500 text-stone-950'
          }`}
        >
          <div className="flex items-center gap-2.5">
            <span className="text-2xl sm:text-3xl font-extrabold tracking-tight">
              Bàn {String(order.tables?.table_number ?? '?').padStart(2, '0')}
            </span>
          </div>
          <div className="text-right">
            <p className="text-sm font-extrabold">{formatTime(order.created_at)}</p>
            <p
              className={`text-xs font-semibold ${
                order.status === 'new' ? 'text-brand-100' : 'text-stone-900/80'
              }`}
            >
              {formatElapsedMinutes(order.created_at)}
            </p>
          </div>
        </div>

        {/* Dishes */}
        <div className="p-4 space-y-3 flex-1">
          {(order.order_items ?? []).map((oi, idx) => {
            const opts = Array.isArray(oi.selected_options) ? oi.selected_options : [];
            return (
              <div
                key={oi.id ?? `${order.id}-${idx}`}
                className="pb-3 border-b border-stone-200 last:border-b-0 last:pb-0"
              >
                <div className="flex items-start gap-2.5">
                  <span className="min-w-9 h-9 px-2 rounded-xl bg-stone-900 text-white text-xl font-extrabold flex items-center justify-center shrink-0">
                    {oi.quantity}×
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="text-xl font-extrabold text-stone-900 leading-snug">
                      {oi.menu_items?.name ?? 'Món ăn'}
                    </p>
                    {opts.length > 0 && (
                      <div className="mt-1 flex flex-wrap gap-1.5">
                        {opts.map((o, oIdx) => (
                          <span
                            key={o.id ?? oIdx}
                            className="inline-flex px-2.5 py-0.5 rounded-lg bg-brand-100 text-brand-900 text-sm font-bold"
                          >
                            {o.name}
                          </span>
                        ))}
                      </div>
                    )}
                    {oi.note && (
                      <p className="mt-1.5 rounded-lg bg-amber-50 border border-amber-200 px-2.5 py-1.5 text-base font-bold text-amber-950">
                        Ghi chú: {oi.note}
                      </p>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>

        {/* Action footer */}
        <div className="px-4 py-3 bg-stone-50 border-t border-stone-200 flex items-center gap-2.5">
          {primaryNext && (
            <button
              type="button"
              disabled={isBusy}
              onClick={() => handleTransitionOrder(order.id, primaryNext)}
              className={`flex-1 h-14 px-4 rounded-xl text-white font-extrabold text-lg shadow transition flex items-center justify-center gap-2 disabled:opacity-60 ${
                primaryNext === 'preparing'
                  ? 'bg-brand-600 hover:bg-brand-700 active:bg-brand-800'
                  : 'bg-herb-700 hover:bg-herb-600 active:bg-teal-800'
              }`}
            >
              {primaryNext === 'preparing' ? (
                <>
                  <ChefHat className="w-5 h-5" />
                  <span>Nhận làm</span>
                </>
              ) : (
                <>
                  <CheckCircle2 className="w-5 h-5" />
                  <span>Đã lên món</span>
                </>
              )}
            </button>
          )}

          {canCancel && (
            <button
              type="button"
              disabled={isBusy}
              onClick={() => handleTransitionOrder(order.id, 'cancelled')}
              title="Hủy đơn này"
              className="h-14 px-4 rounded-xl bg-white hover:bg-red-50 border-2 border-red-200 text-red-700 font-bold text-base transition inline-flex items-center justify-center gap-1.5 disabled:opacity-60"
            >
              <XCircle className="w-5 h-5" />
              <span>Hủy</span>
            </button>
          )}
        </div>
      </article>
    );
  };

  return (
    <main className="max-w-[1600px] mx-auto px-4 sm:px-6 py-5 space-y-5">
      {/* Kitchen top control bar */}
      <div className="bg-white rounded-2xl border border-stone-200 px-5 py-4 shadow-sm flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-4">
          <div>
            <h1 className="text-2xl font-extrabold text-stone-900">Màn hình Bếp (KDS)</h1>
            <p className="text-sm text-stone-500 flex items-center gap-2 mt-0.5">
              <span className="inline-flex items-center gap-1.5 font-semibold text-herb-700">
                <span className="w-2.5 h-2.5 rounded-full bg-herb-600 animate-pulse" />
                {realtimeLive ? 'Realtime đang kết nối' : 'Tự động làm mới 5s'}
              </span>
              {lastSync && <span>• Cập nhật lúc {formatTime(lastSync)}</span>}
            </p>
          </div>

          <div className="flex items-center gap-2">
            <span className="px-3.5 py-1.5 rounded-xl bg-brand-100 text-brand-900 font-extrabold text-base">
              Đơn mới: {newOrders.length}
            </span>
            <span className="px-3.5 py-1.5 rounded-xl bg-amber-100 text-amber-900 font-extrabold text-base">
              Đang làm: {preparingOrders.length}
            </span>
            <span className="px-3.5 py-1.5 rounded-xl bg-teal-100 text-teal-900 font-extrabold text-base">
              Yêu cầu bàn: {requests.length}
            </span>
          </div>
        </div>

        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={() => {
              const next = !soundEnabled;
              setSoundEnabled(next);
              if (next) playKitchenChime();
            }}
            className={`h-12 px-4 rounded-xl font-bold text-base inline-flex items-center gap-2 border transition ${
              soundEnabled
                ? 'bg-amber-50 border-amber-300 text-amber-900'
                : 'bg-stone-100 border-stone-300 text-stone-600'
            }`}
          >
            {soundEnabled ? <Volume2 className="w-5 h-5" /> : <VolumeX className="w-5 h-5" />}
            <span>{soundEnabled ? 'Âm báo: Bật' : 'Âm báo: Tắt'}</span>
          </button>

          <button
            type="button"
            onClick={() => loadKitchenData(false)}
            disabled={loading}
            className="h-12 px-4 rounded-xl bg-stone-900 hover:bg-stone-800 text-white font-bold text-base inline-flex items-center gap-2 transition"
          >
            <RefreshCw className={`w-5 h-5 ${loading ? 'animate-spin' : ''}`} />
            <span>Làm mới</span>
          </button>
        </div>
      </div>

      {error && (
        <div className="rounded-2xl bg-red-50 border border-red-200 p-4 flex items-center gap-3 text-red-800 font-semibold text-base">
          <AlertCircle className="w-5 h-5 shrink-0 text-red-600" />
          <span>{error}</span>
        </div>
      )}

      {/* 3-column Tablet/Landscape KDS Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Column 1: NEW orders */}
        <section className="lg:col-span-4 space-y-4">
          <div className="flex items-center justify-between px-1">
            <h2 className="text-xl font-extrabold text-brand-800 flex items-center gap-2">
              <Clock className="w-6 h-6 text-brand-600" />
              <span>Đơn mới ({newOrders.length})</span>
            </h2>
          </div>

          {newOrders.length === 0 ? (
            <div className="bg-white rounded-2xl border border-dashed border-stone-300 p-8 text-center text-stone-500 font-semibold text-base">
              Chưa có đơn mới nào
            </div>
          ) : (
            <div className="space-y-4">{newOrders.map(renderOrderCard)}</div>
          )}
        </section>

        {/* Column 2: PREPARING orders */}
        <section className="lg:col-span-4 space-y-4">
          <div className="flex items-center justify-between px-1">
            <h2 className="text-xl font-extrabold text-amber-800 flex items-center gap-2">
              <ChefHat className="w-6 h-6 text-amber-600" />
              <span>Đang chế biến ({preparingOrders.length})</span>
            </h2>
          </div>

          {preparingOrders.length === 0 ? (
            <div className="bg-white rounded-2xl border border-dashed border-stone-300 p-8 text-center text-stone-500 font-semibold text-base">
              Không có đơn đang chế biến
            </div>
          ) : (
            <div className="space-y-4">{preparingOrders.map(renderOrderCard)}</div>
          )}
        </section>

        {/* Column 3: TABLE REQUESTS (call_staff / request_payment) */}
        <section className="lg:col-span-4 space-y-4">
          <div className="flex items-center justify-between px-1">
            <h2 className="text-xl font-extrabold text-herb-700 flex items-center gap-2">
              <BellRing className="w-6 h-6 text-herb-600" />
              <span>Yêu cầu từ bàn ({requests.length})</span>
            </h2>
          </div>

          {requests.length === 0 ? (
            <div className="bg-white rounded-2xl border border-dashed border-stone-300 p-8 text-center text-stone-500 font-semibold text-base">
              Không có bàn nào đang gọi
            </div>
          ) : (
            <div className="space-y-3.5">
              {requests.map((req) => {
                const isPayment = req.type === 'request_payment';
                const isBusy = busyId === req.id;
                return (
                  <article
                    key={req.id}
                    className={`bg-white rounded-2xl border-2 p-4 shadow-sm flex items-center justify-between gap-3 ${
                      isPayment ? 'border-herb-600' : 'border-amber-500'
                    }`}
                  >
                    <div className="flex items-center gap-3.5 min-w-0">
                      <div
                        className={`w-14 h-14 rounded-2xl flex items-center justify-center shrink-0 ${
                          isPayment
                            ? 'bg-herb-100 text-herb-700'
                            : 'bg-amber-100 text-amber-800'
                        }`}
                      >
                        {isPayment ? (
                          <Receipt className="w-7 h-7" />
                        ) : (
                          <BellRing className="w-7 h-7" />
                        )}
                      </div>
                      <div className="min-w-0">
                        <p className="text-2xl font-extrabold text-stone-900 leading-tight">
                          Bàn {String(req.tables?.table_number ?? '?').padStart(2, '0')}
                        </p>
                        <p
                          className={`text-base font-bold mt-0.5 ${
                            isPayment ? 'text-herb-700' : 'text-amber-800'
                          }`}
                        >
                          {isPayment ? 'Yêu cầu thanh toán' : 'Gọi nhân viên'}
                        </p>
                        {req.note && (
                          <p className="text-sm font-semibold text-stone-700 mt-0.5 break-words">
                            {req.note}
                          </p>
                        )}
                        <p className="text-xs font-semibold text-stone-500 mt-0.5">
                          {formatTime(req.created_at)} • {formatElapsedMinutes(req.created_at)}
                        </p>
                      </div>
                    </div>

                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => handleCompleteRequest(req.id)}
                      className="h-14 px-5 rounded-xl bg-stone-900 hover:bg-stone-800 active:bg-stone-700 text-white font-extrabold text-lg inline-flex items-center gap-1.5 shrink-0 disabled:opacity-60 transition"
                    >
                      <Check className="w-5 h-5" />
                      <span>Xong</span>
                    </button>
                  </article>
                );
              })}
            </div>
          )}

          {/* Served orders waiting for payment (served -> paid) */}
          <div className="pt-2 space-y-3">
            <h3 className="text-lg font-extrabold text-stone-800 flex items-center justify-between px-1">
              <span>Chờ thanh toán ({servedOrders.length})</span>
              <span className="text-xs font-semibold text-stone-500">Đã lên món</span>
            </h3>
            {servedOrders.length === 0 ? (
              <div className="bg-white rounded-2xl border border-dashed border-stone-300 p-5 text-center text-stone-500 font-semibold text-sm">
                Chưa có đơn nào chờ thanh toán
              </div>
            ) : (
              servedOrders.map((order) => {
                const isBusy = busyId === order.id;
                const canPay = VALID_NEXT_ORDER_STATUSES[order.status].includes('paid');
                return (
                  <article
                    key={order.id}
                    className="bg-white rounded-2xl border-2 border-stone-300 p-4 shadow-sm flex items-center justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <p className="text-xl font-extrabold text-stone-900">
                        Bàn {String(order.tables?.table_number ?? '?').padStart(2, '0')}
                      </p>
                      <p className="text-sm font-bold text-brand-700 mt-0.5">
                        {formatVND(order.total_amount ?? 0)} •{' '}
                        {(order.order_items ?? []).reduce((s, i) => s + i.quantity, 0)} món
                      </p>
                      <p className="text-xs text-stone-500 mt-0.5">
                        Lúc {formatTime(order.created_at)}
                      </p>
                    </div>
                    {canPay && (
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => handleTransitionOrder(order.id, 'paid')}
                        className="h-12 px-4 rounded-xl bg-herb-700 hover:bg-herb-600 text-white font-extrabold text-sm inline-flex items-center gap-1.5 shrink-0 disabled:opacity-60 transition"
                      >
                        <Receipt className="w-4 h-4" />
                        <span>Đã thanh toán</span>
                      </button>
                    )}
                  </article>
                );
              })
            )}
          </div>

          {/* Quick summary of order totals in kitchen */}
          {orders.length > 0 && (
            <div className="bg-stone-900 text-white rounded-2xl p-4 flex items-center justify-between">
              <span className="text-sm font-semibold text-stone-300">
                Tổng giá trị {orders.length} đơn chưa thanh toán
              </span>
              <span className="text-xl font-extrabold text-amber-300">
                {formatVND(orders.reduce((s, o) => s + (o.total_amount ?? 0), 0))}
              </span>
            </div>
          )}
        </section>
      </div>
    </main>
  );
}
