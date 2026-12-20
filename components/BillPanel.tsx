'use client';

import { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import {
  Check,
  Copy,
  QrCode,
  Receipt,
  RefreshCw,
  UtensilsCrossed,
} from 'lucide-react';
import { ORDER_STATUS_META, formatTime, formatVND } from '@/lib/format';
import type { CurrentGuestBillResponse, TableBillRecord } from '@/lib/types';

interface BillPanelProps {
  bill: TableBillRecord | null;
  finalizedBill: CurrentGuestBillResponse | null;
  loading: boolean;
  onRefresh: () => void;
  onBackToMenu: () => void;
  onRequestPayment: () => void;
}

export function BillPanel({
  bill,
  finalizedBill,
  loading,
  onRefresh,
  onBackToMenu,
  onRequestPayment,
}: BillPanelProps) {
  const [qrUrl, setQrUrl] = useState<string | null>(null);
  const [copiedKey, setCopiedKey] = useState<'account' | 'content' | null>(null);

  const openBill = finalizedBill?.bill ?? null;
  const vietqr = finalizedBill?.vietqr ?? null;

  useEffect(() => {
    let cancelled = false;
    if (!vietqr?.payload) {
      setQrUrl(null);
      return;
    }
    QRCode.toDataURL(vietqr.payload, {
      width: 340,
      margin: 2,
      errorCorrectionLevel: 'M',
    })
      .then((url) => {
        if (!cancelled) setQrUrl(url);
      })
      .catch(() => {
        if (!cancelled) setQrUrl(null);
      });
    return () => {
      cancelled = true;
    };
  }, [vietqr?.payload]);

  const handleCopy = async (text: string, key: 'account' | 'content') => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      setTimeout(() => setCopiedKey(null), 2000);
    } catch {
      // ignore clipboard errors on restricted contexts
    }
  };

  // Case 1: Staff has finalized the bill -> show finalized bill + VietQR!
  if (openBill) {
    return (
      <div className="space-y-4">
        <div className="bg-white rounded-2xl border border-shell-border px-4 py-3 shadow-sm flex items-center justify-between gap-2">
          <div>
            <p className="text-base font-extrabold text-shell-ink">
              Hóa đơn đã chốt • #{openBill.bill_code}
            </p>
            <p className="text-xs text-shell-muted">
              Chốt lúc {formatTime(openBill.created_at)}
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

        {/* Finalized items */}
        <article className="bg-white rounded-2xl border border-shell-border shadow-soft overflow-hidden">
          <div className="px-4 py-3 bg-shell-bg/60 border-b border-shell-border flex items-center justify-between">
            <span className="text-sm font-extrabold text-shell-ink">Chi tiết món đã chốt</span>
            <span className="text-xs font-extrabold px-2.5 py-1 rounded-full bg-amber-100 text-amber-900 border border-amber-200">
              Chờ thanh toán
            </span>
          </div>

          <div className="px-4 py-2.5 divide-y divide-shell-border/60">
            {(openBill.items_snapshot ?? []).map((item, idx) => (
              <div
                key={item.order_item_id ?? idx}
                className="py-2 flex items-start justify-between gap-3 text-sm"
              >
                <div className="min-w-0">
                  <p className="font-bold text-shell-ink">
                    <span className="text-brand-700 mr-1">{item.quantity}×</span>
                    {item.name}
                  </p>
                  {item.note && (
                    <p className="text-xs text-shell-muted italic">Ghi chú: {item.note}</p>
                  )}
                </div>
                <span className="font-extrabold text-shell-ink shrink-0">
                  {formatVND(item.line_total)}
                </span>
              </div>
            ))}
          </div>

          <div className="px-4 py-3 bg-shell-bg/50 border-t border-shell-border space-y-1.5 text-sm">
            <div className="flex justify-between text-shell-muted font-semibold">
              <span>Tạm tính</span>
              <span>{formatVND(openBill.subtotal)}</span>
            </div>
            {openBill.discount_amount > 0 && (
              <div className="flex justify-between text-herb-700 font-bold">
                <span>
                  Giảm giá{openBill.discount_reason ? ` (${openBill.discount_reason})` : ''}
                </span>
                <span>-{formatVND(openBill.discount_amount)}</span>
              </div>
            )}
            {openBill.service_fee_percent > 0 && (
              <div className="flex justify-between text-shell-muted font-semibold">
                <span>Phí dịch vụ ({openBill.service_fee_percent}%)</span>
                <span>+{formatVND(openBill.service_fee_amount)}</span>
              </div>
            )}
            <div className="flex justify-between items-baseline pt-2 border-t border-shell-border text-lg font-extrabold text-brand-700">
              <span>TỔNG CỘNG</span>
              <span className="text-2xl">{formatVND(openBill.total)}</span>
            </div>
          </div>
        </article>

        {/* VietQR Card */}
        {vietqr && (
          <section className="bg-white rounded-3xl border-2 border-brand-200 p-5 shadow-soft text-center space-y-4">
            <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-brand-50 text-brand-800 text-xs font-extrabold">
              <QrCode className="w-4 h-4" />
              <span>Quét mã VietQR để chuyển khoản</span>
            </div>

            {qrUrl && (
              <div className="flex justify-center">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={qrUrl}
                  alt={`VietQR thanh toán bill ${openBill.bill_code}`}
                  className="w-64 h-64 rounded-2xl border border-stone-200 p-2 bg-white shadow-sm"
                />
              </div>
            )}

            <div className="bg-shell-bg rounded-2xl p-4 text-left space-y-2.5 text-sm">
              <div className="flex items-center justify-between gap-2">
                <span className="text-shell-muted font-semibold">Ngân hàng</span>
                <span className="font-extrabold text-shell-ink">{vietqr.bank_name}</span>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-shell-muted font-semibold">Số tài khoản</span>
                <div className="flex items-center gap-2">
                  <span className="font-mono font-extrabold text-base text-shell-ink">
                    {vietqr.bank_account_number}
                  </span>
                  <button
                    type="button"
                    onClick={() => handleCopy(vietqr.bank_account_number, 'account')}
                    className="h-8 px-2.5 rounded-lg bg-white border border-shell-border hover:bg-brand-50 text-brand-700 text-xs font-extrabold inline-flex items-center gap-1"
                  >
                    {copiedKey === 'account' ? (
                      <>
                        <Check className="w-3.5 h-3.5" />
                        <span>Đã chép</span>
                      </>
                    ) : (
                      <>
                        <Copy className="w-3.5 h-3.5" />
                        <span>Sao chép</span>
                      </>
                    )}
                  </button>
                </div>
              </div>
              {vietqr.bank_account_name && (
                <div className="flex items-center justify-between gap-2">
                  <span className="text-shell-muted font-semibold">Chủ tài khoản</span>
                  <span className="font-extrabold text-shell-ink">{vietqr.bank_account_name}</span>
                </div>
              )}
              <div className="flex items-center justify-between gap-2">
                <span className="text-shell-muted font-semibold">Số tiền</span>
                <span className="font-extrabold text-lg text-brand-700">
                  {formatVND(vietqr.amount)}
                </span>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-shell-muted font-semibold">Nội dung CK</span>
                <div className="flex items-center gap-2">
                  <span className="font-mono font-extrabold text-shell-ink">
                    {vietqr.transfer_content}
                  </span>
                  <button
                    type="button"
                    onClick={() => handleCopy(vietqr.transfer_content, 'content')}
                    className="h-8 px-2 rounded-lg bg-white border border-shell-border hover:bg-brand-50 text-stone-700 text-xs font-bold inline-flex items-center gap-1"
                  >
                    {copiedKey === 'content' ? (
                      <Check className="w-3.5 h-3.5 text-herb-700" />
                    ) : (
                      <Copy className="w-3.5 h-3.5" />
                    )}
                  </button>
                </div>
              </div>
            </div>
          </section>
        )}
      </div>
    );
  }

  // Case 2: Bill has NOT been finalized yet
  const orders = bill?.orders ?? [];
  const grandTotal = bill?.grand_total ?? 0;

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

      {/* Unfinalized notice */}
      <div className="rounded-2xl bg-amber-50 border border-amber-200 px-4 py-3.5 text-amber-950 text-sm font-semibold flex items-center gap-2.5">
        <Receipt className="w-5 h-5 text-amber-700 shrink-0" />
        <span>Nhân viên sẽ mang hóa đơn đến bàn (hoặc bấm &quot;Yêu cầu thanh toán&quot; để nhân viên chốt bill &amp; hiện mã QR tại đây).</span>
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
                    {(order.order_items ?? []).map((oi, itemIdx) => (
                      <div
                        key={oi.id ?? `${order.id}-${itemIdx}`}
                        className="py-2 flex items-start justify-between gap-3 text-sm"
                      >
                        <div className="min-w-0">
                          <p className="font-bold text-shell-ink">
                            <span className="text-brand-700 mr-1">{oi.quantity}×</span>
                            {oi.menu_items?.name ?? 'Món ăn'}
                          </p>
                          {oi.unit_price != null && (
                            <p className="text-xs text-shell-muted">
                              {formatVND(oi.unit_price)}
                              {oi.options_price != null && oi.options_price !== 0
                                ? ` + ${formatVND(oi.options_price)}`
                                : ''}
                            </p>
                          )}
                        </div>
                        <span className="font-extrabold text-shell-ink shrink-0">
                          {oi.line_total != null ? formatVND(oi.line_total) : '—'}
                        </span>
                      </div>
                    ))}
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
              <span className="text-base font-semibold text-stone-300">
                Tổng cộng ({orders.length} đợt)
              </span>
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
