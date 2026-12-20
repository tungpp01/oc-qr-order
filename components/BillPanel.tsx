'use client';

import { Receipt, RefreshCw, UtensilsCrossed } from 'lucide-react';
import { ORDER_STATUS_META, formatTime, formatVND, formatWeightDisplay } from '@/lib/format';
import type { TableBillRecord } from '@/lib/types';

interface BillPanelProps {
  bill: TableBillRecord | null;
  loading: boolean;
  onRefresh: () => void;
  onBackToMenu: () => void;
  onRequestPayment: () => void;
}

export function BillPanel({
  bill,
  loading,
  onRefresh,
  onBackToMenu,
  onRequestPayment,
}: BillPanelProps) {
  const orders = bill?.orders ?? [];
  const grandTotal = bill?.grand_total ?? 0;
  const isBillEstimated =
    Boolean(bill?.is_estimated) ||
    orders.some((o) => o.is_estimated || (o.order_items ?? []).some((oi) => oi.is_estimated));

  return (
    <div className="space-y-4">
      <div className="bg-white rounded-2xl border border-shell-border px-4 py-3 shadow-sm flex items-center justify-between gap-2">
        <div>
          <p className="text-base font-extrabold text-shell-ink">Hóa đơn phiên hiện tại</p>
          <p className="text-xs text-shell-muted">
            {bill?.opened_at ? `Mở bàn lúc ${formatTime(bill.opened_at)}` : 'Không gồm đơn đã hủy'}
          </p>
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

      {orders.length === 0 ? (
        <div className="bg-white rounded-3xl border border-shell-border p-8 text-center shadow-soft">
          <div className="w-16 h-16 rounded-2xl bg-brand-50 text-brand-600 flex items-center justify-center mx-auto mb-4">
            <UtensilsCrossed className="w-8 h-8" />
          </div>
          <h3 className="text-xl font-extrabold text-shell-ink">Chưa có món nào trong hóa đơn</h3>
          <p className="text-sm text-shell-muted mt-1.5">
            Các đợt gọi món hợp lệ (không tính đơn đã hủy) sẽ được cộng dồn tại đây.
          </p>
          <button
            type="button"
            onClick={onBackToMenu}
            className="mt-5 inline-flex items-center justify-center h-12 px-6 rounded-xl bg-brand-600 hover:bg-brand-700 text-white font-bold text-base shadow transition"
          >
            Xem thực đơn
          </button>
        </div>
      ) : (
        <>
          <div className="space-y-3">
            {orders.map((order, idx) => {
              const meta = ORDER_STATUS_META[order.status] ?? ORDER_STATUS_META.new;
              return (
                <article
                  key={order.id}
                  className="bg-white rounded-2xl border border-shell-border shadow-soft overflow-hidden"
                >
                  <div className="px-4 py-3 bg-shell-bg/60 border-b border-shell-border flex items-center justify-between gap-2">
                    <span className="text-sm font-extrabold text-shell-ink">
                      Đợt #{idx + 1} • {formatTime(order.created_at)}
                    </span>
                    <span
                      className={`text-xs font-extrabold px-2.5 py-1 rounded-full border ${meta.badgeClass}`}
                    >
                      {meta.label}
                    </span>
                  </div>

                  <div className="px-4 py-2.5 divide-y divide-shell-border/60">
                    {(order.order_items ?? []).map((oi, itemIdx) => {
                      const orderedWeightG = oi.ordered_weight_g ?? oi.weight_g ?? null;
                      const actualWeightG = oi.actual_weight_g ?? null;
                      const isWeight = orderedWeightG != null;
                      const isEst = Boolean(oi.is_estimated);
                      return (
                        <div
                          key={oi.id ?? `${order.id}-${itemIdx}`}
                          className="py-2 flex items-start justify-between gap-3 text-sm"
                        >
                          <div className="min-w-0">
                            <p className="font-bold text-shell-ink">
                              {!isWeight && <span className="text-brand-700 mr-1">{oi.quantity}×</span>}
                              {oi.menu_items?.name ?? 'Món ăn'}
                            </p>
                            {isWeight && (
                              <p className="text-xs font-bold mt-0.5">
                                {actualWeightG != null ? (
                                  <span className="text-teal-700">
                                    Đã cân: {formatWeightDisplay(actualWeightG)}
                                  </span>
                                ) : (
                                  <span className="text-amber-800">
                                    Đặt {formatWeightDisplay(orderedWeightG)} • Tạm tính
                                  </span>
                                )}
                              </p>
                            )}
                            {oi.unit_price != null && (
                              <p className="text-xs text-shell-muted">
                                {formatVND(oi.unit_price)}
                                {isWeight ? '/kg' : ''}
                                {oi.options_price != null && oi.options_price !== 0
                                  ? ` + ${formatVND(oi.options_price)}`
                                  : ''}
                              </p>
                            )}
                          </div>
                          <div className="text-right shrink-0">
                            <span className="font-extrabold text-shell-ink">
                              {oi.line_total != null ? formatVND(oi.line_total) : '—'}
                            </span>
                            {isEst && (
                              <span className="block text-[11px] font-bold text-amber-700">
                                Tạm tính
                              </span>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  <div className="px-4 py-2.5 bg-shell-bg/50 border-t border-shell-border flex items-center justify-between text-sm">
                    <span className="font-semibold text-shell-muted">Tổng đợt #{idx + 1}</span>
                    <span className="font-extrabold text-brand-700">
                      {order.total_amount != null ? formatVND(order.total_amount) : '—'}
                    </span>
                  </div>
                </article>
              );
            })}
          </div>

          <div className="bg-gradient-to-br from-stone-900 to-stone-800 text-white rounded-2xl p-5 shadow-soft space-y-4">
            <div className="flex items-center justify-between gap-2">
              <div>
                <span className="text-base font-semibold text-stone-300">
                  {isBillEstimated ? 'Tổng tạm tính' : 'Tổng cộng'} ({orders.length} đợt)
                </span>
                {isBillEstimated && (
                  <p className="text-xs text-amber-200/90 mt-0.5">
                    Còn món theo cân chưa nhập cân thực tế
                  </p>
                )}
              </div>
              <span className="text-3xl font-extrabold text-amber-300 tracking-tight">
                {formatVND(grandTotal)}
              </span>
            </div>
            <button
              type="button"
              onClick={onRequestPayment}
              className="w-full h-13 py-3.5 rounded-xl bg-white hover:bg-amber-50 text-stone-900 font-extrabold text-base shadow transition flex items-center justify-center gap-2"
            >
              <Receipt className="w-5 h-5 text-brand-600" />
              <span>Yêu cầu thanh toán</span>
            </button>
          </div>
        </>
      )}
    </div>
  );
}
