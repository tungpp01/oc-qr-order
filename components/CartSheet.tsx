'use client';

import { Loader2, Minus, Plus, Send, Trash2, X, AlertCircle } from 'lucide-react';
import { formatLang, formatVND, getDishImage } from '@/lib/format';
import type { CartItem } from '@/lib/types';

interface CartSheetProps {
  open: boolean;
  tableNumber: number;
  items: CartItem[];
  submitting: boolean;
  error: string | null;
  onClose: () => void;
  onUpdateQty: (cartKey: string, delta: number) => void;
  onRemove: (cartKey: string) => void;
  onClear: () => void;
  onSubmitOrder: () => void;
}

export function CartSheet({
  open,
  tableNumber,
  items,
  submitting,
  error,
  onClose,
  onUpdateQty,
  onRemove,
  onClear,
  onSubmitOrder,
}: CartSheetProps) {
  if (!open) return null;

  const totalCount = items.reduce((sum, i) => sum + i.quantity, 0);
  const totalPrice = items.reduce(
    (sum, i) => sum + (i.weightG != null ? i.unitPrice : i.unitPrice * i.quantity),
    0
  );
  const hasWeightItems = items.some((i) => i.weightG != null);

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-stone-950/60 backdrop-blur-[2px]"
      onClick={() => !submitting && onClose()}
      role="dialog"
      aria-modal="true"
      aria-labelledby="cart-sheet-title"
    >
      <div
        className="w-full max-w-lg max-h-[90vh] bg-white rounded-t-3xl sm:rounded-3xl flex flex-col overflow-hidden shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-5 py-4 border-b border-shell-border flex items-center justify-between">
          <div>
            <h2 id="cart-sheet-title" className="text-xl font-extrabold text-shell-ink">
              Xác nhận gọi món
            </h2>
            <p className="text-sm text-shell-muted mt-0.5">
              Bàn {String(tableNumber).padStart(2, '0')} • {totalCount} món đã chọn
            </p>
          </div>
          <div className="flex items-center gap-2">
            {items.length > 0 && (
              <button
                type="button"
                disabled={submitting}
                onClick={onClear}
                className="text-xs font-semibold text-red-600 hover:text-red-700 px-2.5 py-1.5 rounded-lg hover:bg-red-50 transition"
              >
                Xóa tất cả
              </button>
            )}
            <button
              type="button"
              disabled={submitting}
              onClick={onClose}
              aria-label="Đóng giỏ hàng"
              className="w-10 h-10 rounded-full bg-shell-bg text-shell-ink flex items-center justify-center hover:bg-stone-200 transition"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Cart items */}
        <div className="flex-1 overflow-y-auto px-5 py-4 space-y-3.5">
          {error && (
            <div className="rounded-xl bg-red-50 border border-red-200 p-3.5 flex items-start gap-2.5 text-red-800 text-sm">
              <AlertCircle className="w-5 h-5 shrink-0 mt-0.5 text-red-600" />
              <div>
                <p className="font-bold">Không thể gửi order</p>
                <p className="mt-0.5">{error}</p>
              </div>
            </div>
          )}

          {items.length === 0 ? (
            <div className="text-center py-10 text-shell-muted">
              <p className="text-base font-semibold">Giỏ hàng đang trống</p>
              <p className="text-sm mt-1">Hãy chọn thêm món ngon từ thực đơn nhé!</p>
            </div>
          ) : (
            items.map((item) => (
              <div
                key={item.cartKey}
                className="flex gap-3 p-3 rounded-2xl border border-shell-border bg-shell-bg/60"
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={getDishImage(item.menuItem)}
                  alt={item.menuItem.name}
                  className="w-16 h-16 rounded-xl object-cover shrink-0 bg-brand-50"
                />
                <div className="flex-1 min-w-0">
                  <div className="flex items-start justify-between gap-2">
                    <h3 className="text-base font-bold text-shell-ink leading-snug">
                      {item.menuItem.name}
                    </h3>
                    <button
                      type="button"
                      disabled={submitting}
                      onClick={() => onRemove(item.cartKey)}
                      aria-label={`Xóa ${item.menuItem.name}`}
                      className="text-stone-400 hover:text-red-600 p-1 -mr-1 transition"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>

                  {item.selectedOptions.length > 0 && (
                    <p className="text-xs font-medium text-brand-800 mt-1">
                      {item.selectedOptions.map((o) => o.name).join(' • ')}
                    </p>
                  )}

                  {item.note && (
                    <p className="text-xs text-shell-muted italic mt-1">
                      Ghi chú: {item.note}
                    </p>
                  )}

                  <div className="mt-2.5 flex items-center justify-between gap-2">
                    <div>
                      <span className="text-base font-extrabold text-brand-700">
                        Tạm tính: {formatVND(item.weightG != null ? item.unitPrice : item.unitPrice * item.quantity)}
                      </span>
                      {item.weightG != null && (
                        <p className="text-[11px] font-semibold text-teal-700">
                          Đặt {formatLang(item.weightG)} ({item.weightG}g) • Giá chính xác sau khi cân
                        </p>
                      )}
                    </div>

                    <div className="flex items-center bg-white border border-shell-border rounded-xl p-0.5 shrink-0">
                      <button
                        type="button"
                        disabled={submitting}
                        onClick={() => onUpdateQty(item.cartKey, -1)}
                        aria-label={item.weightG != null ? 'Giảm khối lượng' : 'Giảm số lượng'}
                        className="w-8 h-8 rounded-lg flex items-center justify-center text-shell-ink hover:bg-shell-bg"
                      >
                        <Minus className="w-4 h-4" />
                      </button>
                      <span className="min-w-[44px] px-1 text-center text-xs sm:text-sm font-extrabold">
                        {item.weightG != null ? formatLang(item.weightG) : item.quantity}
                      </span>
                      <button
                        type="button"
                        disabled={submitting}
                        onClick={() => onUpdateQty(item.cartKey, 1)}
                        aria-label={item.weightG != null ? 'Tăng khối lượng' : 'Tăng số lượng'}
                        className="w-8 h-8 rounded-lg flex items-center justify-center text-shell-ink hover:bg-shell-bg"
                      >
                        <Plus className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            ))
          )}
        </div>

        {/* Footer */}
        {items.length > 0 && (
          <div className="border-t border-shell-border bg-white px-5 pt-4 pb-safe space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-sm sm:text-base font-semibold text-shell-muted">
                {hasWeightItems
                  ? 'Tạm tính (món theo cân tính chính xác sau khi cân)'
                  : 'Tạm tính (giá cuối tính theo máy chủ)'}
              </span>
              <span className="text-2xl font-extrabold text-brand-700">
                {formatVND(totalPrice)}
              </span>
            </div>

            <button
              type="button"
              disabled={submitting}
              onClick={onSubmitOrder}
              className="w-full h-14 rounded-2xl bg-brand-600 hover:bg-brand-700 active:bg-brand-800 disabled:bg-brand-400 text-white font-extrabold text-base shadow-md transition flex items-center justify-center gap-2"
            >
              {submitting ? (
                <>
                  <Loader2 className="w-5 h-5 animate-spin" />
                  <span>Đang gửi xuống bếp...</span>
                </>
              ) : (
                <>
                  <Send className="w-5 h-5" />
                  <span>Xác nhận & Gửi order</span>
                </>
              )}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
