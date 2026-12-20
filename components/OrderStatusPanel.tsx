'use client';

import { useState } from 'react';
import {
  CheckCircle2,
  ChefHat,
  Clock,
  Receipt,
  RefreshCw,
  UtensilsCrossed,
  XCircle,
  Radio,
  Trash2,
} from 'lucide-react';
import {
  ORDER_STATUS_META,
  formatTime,
  formatVND,
  formatWeightDisplay,
  getDishImage,
} from '@/lib/format';
import type { MenuItem, OrderItemRecord, OrderRecord } from '@/lib/types';

interface OrderStatusPanelProps {
  orders: OrderRecord[];
  menuMap: Map<string, MenuItem>;
  loading: boolean;
  realtimeConnected: boolean;
  lastUpdatedAt: string | null;
  cancellingOrderId: string | null;
  onRefresh: () => void;
  onBackToMenu: () => void;
  onRequestPayment: () => void;
  onCancelOrder: (orderId: string) => Promise<void>;
}

const STEPS = [
  { key: 'new', label: 'Đã nhận', icon: Clock },
  { key: 'preparing', label: 'Đang làm', icon: ChefHat },
  { key: 'served', label: 'Đã lên món', icon: CheckCircle2 },
] as const;

function getOrderItemSnapshotTotal(oi: OrderItemRecord): number | null {
  if (oi.line_total != null) return oi.line_total;
  if (oi.unit_price != null) {
    return (oi.unit_price + (oi.options_price ?? 0)) * oi.quantity;
  }
  return null;
}

function getOrderSnapshotTotal(order: OrderRecord): number | null {
  if (order.total_amount != null) return order.total_amount;
  const items = order.order_items ?? [];
  if (items.length === 0) return null;
  let sum = 0;
  for (const oi of items) {
    const itemTotal = getOrderItemSnapshotTotal(oi);
    if (itemTotal == null) return null;
    sum += itemTotal;
  }
  return sum;
}

export function OrderStatusPanel({
  orders,
  menuMap,
  loading,
  realtimeConnected,
  lastUpdatedAt,
  cancellingOrderId,
  onRefresh,
  onBackToMenu,
  onRequestPayment,
  onCancelOrder,
}: OrderStatusPanelProps) {
  const [confirmCancelOrder, setConfirmCancelOrder] = useState<{ id: string; round: number } | null>(null);

  const activeOrders = orders.filter((o) => o.status !== 'cancelled');

  let hasAnySnapshotTotal = false;
  let tableTotal = 0;
  for (const order of activeOrders) {
    const orderTotal = getOrderSnapshotTotal(order);
    if (orderTotal != null) {
      hasAnySnapshotTotal = true;
      tableTotal += orderTotal;
    }
  }

  const hasAnyEstimated = activeOrders.some(
    (o) => o.is_estimated || (o.order_items ?? []).some((oi) => oi.is_estimated)
  );

  const totalDishes = activeOrders.reduce(
    (sum, o) => sum + (o.order_items ?? []).reduce((s, i) => s + i.quantity, 0),
    0
  );

  const handleConfirmCancel = async () => {
    if (!confirmCancelOrder) return;
    const id = confirmCancelOrder.id;
    setConfirmCancelOrder(null);
    await onCancelOrder(id);
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-2 bg-white rounded-2xl border border-shell-border px-4 py-3 shadow-sm">
        <div className="flex items-center gap-2 text-sm">
          <span className="relative flex h-2.5 w-2.5">
            <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-herb-600 opacity-75" />
            <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-herb-600" />
          </span>
          <span className="font-semibold text-shell-ink">
            {realtimeConnected ? 'Đang đồng bộ trực tiếp' : 'Tự động cập nhật'}
          </span>
          {lastUpdatedAt && (
            <span className="text-xs text-shell-muted hidden sm:inline">
              • {formatTime(lastUpdatedAt)}
            </span>
          )}
        </div>

        <button
          type="button"
          onClick={onRefresh}
          disabled={loading}
          className="inline-flex items-center gap-1.5 text-sm font-bold text-brand-700 hover:bg-brand-50 px-3 py-1.5 rounded-xl transition"
        >
          <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          <span>Làm mới</span>
        </button>
      </div>

      {orders.length > 0 && (
        <div className="bg-gradient-to-br from-stone-900 to-stone-800 text-white rounded-2xl p-5 shadow-soft">
          <div className="flex items-center justify-between gap-3">
            <div>
              <p className="text-stone-300 text-sm font-medium">
                {hasAnyEstimated ? 'Tạm tính tiền bàn' : 'Tổng tiền bàn'} ({totalDishes} món)
              </p>
              <p className="text-3xl font-extrabold tracking-tight mt-1 text-amber-300">
                {hasAnySnapshotTotal ? formatVND(tableTotal) : '—'}
              </p>
              {hasAnyEstimated && (
                <p className="text-xs text-amber-200/90 mt-0.5">
                  Còn món theo cân chưa cân thực tế
                </p>
              )}
            </div>
            <button
              type="button"
              onClick={onRequestPayment}
              className="inline-flex items-center gap-2 bg-white text-stone-900 hover:bg-amber-50 font-extrabold text-sm px-4 py-3 rounded-xl shadow transition shrink-0"
            >
              <Receipt className="w-4 h-4 text-brand-600" />
              <span>Thanh toán</span>
            </button>
          </div>
        </div>
      )}

      {orders.length === 0 ? (
        <div className="bg-white rounded-3xl border border-shell-border p-8 text-center shadow-soft">
          <div className="w-16 h-16 rounded-2xl bg-brand-50 text-brand-600 flex items-center justify-center mx-auto mb-4">
            <UtensilsCrossed className="w-8 h-8" />
          </div>
          <h3 className="text-xl font-extrabold text-shell-ink">Bàn chưa có đơn nào</h3>
          <p className="text-base text-shell-muted mt-1.5 max-w-xs mx-auto">
            Chọn món từ thực đơn và bấm gửi order, trạng thái chế biến sẽ hiển thị tại đây.
          </p>
          <button
            type="button"
            onClick={onBackToMenu}
            className="mt-5 inline-flex items-center justify-center h-12 px-6 rounded-xl bg-brand-600 hover:bg-brand-700 text-white font-bold text-base shadow transition"
          >
            Xem thực đơn ngay
          </button>
        </div>
      ) : (
        <div className="space-y-4">
          {orders.map((order, idx) => {
            const roundNumber = orders.length - idx;
            const meta = ORDER_STATUS_META[order.status] ?? ORDER_STATUS_META.new;
            const orderSubtotal = getOrderSnapshotTotal(order);
            const isCancelling = cancellingOrderId === order.id;

            return (
              <article
                key={order.id}
                className="bg-white rounded-2xl border border-shell-border shadow-soft overflow-hidden"
              >
                <div className="px-4 py-3.5 border-b border-shell-border flex items-center justify-between gap-2 bg-shell-bg/60">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="text-base font-extrabold text-shell-ink">
                        Đợt gọi #{roundNumber}
                      </span>
                      <span className="text-xs font-medium text-shell-muted">
                        • {formatTime(order.created_at)}
                      </span>
                    </div>
                    <p className="text-xs text-shell-muted mt-0.5">{meta.description}</p>
                    {order.status === 'cancelled' && order.cancel_reason && (
                      <p className="text-xs font-bold text-red-700 mt-1">
                        Lý do hủy: {order.cancel_reason}
                      </p>
                    )}
                  </div>

                  <span
                    className={`inline-flex items-center gap-1.5 text-xs font-extrabold px-3 py-1.5 rounded-full border shrink-0 ${meta.badgeClass}`}
                  >
                    {order.status === 'cancelled' ? (
                      <XCircle className="w-3.5 h-3.5" />
                    ) : (
                      <Radio className="w-3.5 h-3.5" />
                    )}
                    {meta.label}
                  </span>
                </div>

                {order.status !== 'cancelled' && (
                  <div className="px-4 pt-4 pb-2">
                    <div className="grid grid-cols-3 gap-2">
                      {STEPS.map((step, stepIdx) => {
                        const Icon = step.icon;
                        const reached = meta.stepIndex >= stepIdx;
                        const current = meta.stepIndex === stepIdx;
                        return (
                          <div key={step.key} className="flex flex-col items-center text-center">
                            <div
                              className={`w-9 h-9 rounded-full flex items-center justify-center border-2 transition ${
                                reached
                                  ? current
                                    ? 'bg-brand-600 border-brand-600 text-white shadow'
                                    : 'bg-herb-600 border-herb-600 text-white'
                                  : 'bg-stone-100 border-stone-200 text-stone-400'
                              }`}
                            >
                              <Icon className="w-4 h-4" />
                            </div>
                            <span
                              className={`mt-1.5 text-xs font-bold ${
                                reached ? 'text-shell-ink' : 'text-stone-400'
                              }`}
                            >
                              {step.label}
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}

                <div className="px-4 py-3 divide-y divide-shell-border/70">
                  {(order.order_items ?? []).map((oi, itemIdx) => {
                    const dish = oi.menu_item_id ? menuMap.get(oi.menu_item_id) : undefined;
                    const dishName = oi.menu_items?.name ?? dish?.name ?? 'Món trong thực đơn';
                    const lineTotal = getOrderItemSnapshotTotal(oi);
                    const opts = Array.isArray(oi.selected_options) ? oi.selected_options : [];

                    const orderedWeightG = oi.ordered_weight_g ?? oi.weight_g ?? null;
                    const actualWeightG = oi.actual_weight_g ?? null;
                    const isWeightItem = orderedWeightG != null;
                    const isLineEstimated = Boolean(oi.is_estimated);

                    return (
                      <div key={oi.id ?? `${order.id}-${itemIdx}`} className="py-2.5 flex items-start gap-3">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={getDishImage({
                            name: dishName,
                            image_url: dish?.image_url ?? null,
                          })}
                          alt={dishName}
                          className="w-12 h-12 rounded-xl object-cover shrink-0 bg-brand-50"
                        />
                        <div className="flex-1 min-w-0">
                          <div className="flex items-start justify-between gap-2">
                            <p className="text-base font-bold text-shell-ink leading-snug">
                              {!isWeightItem && (
                                <span className="text-brand-700 mr-1.5">{oi.quantity}x</span>
                              )}
                              {dishName}
                            </p>
                            {lineTotal != null && (
                              <div className="text-right shrink-0">
                                <span className="text-sm font-bold text-shell-ink">
                                  {formatVND(lineTotal)}
                                </span>
                                {isLineEstimated && (
                                  <span className="block text-[11px] font-bold text-amber-700">
                                    Tạm tính
                                  </span>
                                )}
                              </div>
                            )}
                          </div>
                          {isWeightItem && (
                            <p className="text-xs font-bold mt-0.5">
                              {actualWeightG != null ? (
                                <span className="text-teal-700">
                                  Đã cân: {formatWeightDisplay(actualWeightG)}
                                </span>
                              ) : (
                                <span className="text-amber-800">
                                  Đặt {formatWeightDisplay(orderedWeightG)} • Chờ cân thực tế
                                </span>
                              )}
                            </p>
                          )}
                          {oi.unit_price != null && (
                            <p className="text-xs text-shell-muted mt-0.5">
                              Đơn giá: {formatVND(oi.unit_price)}
                              {isWeightItem ? '/kg' : ''}
                              {oi.options_price != null && oi.options_price !== 0
                                ? ` (+${formatVND(oi.options_price)})`
                                : ''}
                            </p>
                          )}
                          {opts.length > 0 && (
                            <p className="text-xs font-medium text-brand-800 mt-0.5">
                              {opts.map((o) => o.name).join(' • ')}
                            </p>
                          )}
                          {oi.note && (
                            <p className="text-xs text-shell-muted italic mt-0.5">
                              Ghi chú: {oi.note}
                            </p>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>

                <div className="px-4 py-3 bg-shell-bg/50 border-t border-shell-border flex items-center justify-between gap-2 text-sm">
                  <div className="flex items-center gap-2">
                    <span className="font-semibold text-shell-muted">Tổng đợt #{roundNumber}:</span>
                    <span className="text-base font-extrabold text-brand-700">
                      {orderSubtotal != null ? formatVND(orderSubtotal) : '—'}
                    </span>
                  </div>

                  {order.status === 'new' && (
                    <button
                      type="button"
                      disabled={isCancelling}
                      onClick={() => setConfirmCancelOrder({ id: order.id, round: roundNumber })}
                      className="h-9 px-3 rounded-xl bg-white hover:bg-red-50 border border-red-200 text-red-700 font-bold text-xs inline-flex items-center gap-1 transition disabled:opacity-50"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>{isCancelling ? 'Đang hủy...' : 'Hủy đơn'}</span>
                    </button>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Confirmation dialog for guest self-cancel */}
      {confirmCancelOrder && (
        <div
          className="fixed inset-0 z-50 bg-stone-950/60 flex items-center justify-center p-4"
          onClick={() => setConfirmCancelOrder(null)}
          role="dialog"
          aria-modal="true"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-sm bg-white rounded-3xl p-6 space-y-4 shadow-2xl"
          >
            <h3 className="text-xl font-extrabold text-shell-ink">
              Hủy đợt gọi #{confirmCancelOrder.round}?
            </h3>
            <p className="text-sm text-shell-muted leading-relaxed">
              Đơn đang ở trạng thái mới nhận. Sau khi hủy, bếp sẽ không chế biến đợt gọi này.
            </p>
            <div className="flex items-center justify-end gap-2.5 pt-2">
              <button
                type="button"
                onClick={() => setConfirmCancelOrder(null)}
                className="h-11 px-4 rounded-xl bg-stone-100 hover:bg-stone-200 text-shell-ink font-bold text-sm"
              >
                Giữ lại
              </button>
              <button
                type="button"
                onClick={handleConfirmCancel}
                className="h-11 px-5 rounded-xl bg-red-600 hover:bg-red-700 text-white font-bold text-sm"
              >
                Xác nhận hủy
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
