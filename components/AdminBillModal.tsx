'use client';

import { useEffect, useState, type FormEvent } from 'react';
import Link from 'next/link';
import QRCode from 'qrcode';
import {
  AlertCircle,
  Banknote,
  CreditCard,
  Printer,
  Receipt,
  X,
  XCircle,
} from 'lucide-react';
import {
  fetchAdminBillPrintData,
  fetchAdminOrders,
  fetchAdminSettings,
  finalizeAdminSessionBill,
  payAdminBill,
  voidAdminBill,
} from '@/lib/api-client';
import { formatVND } from '@/lib/format';
import type { AdminTableWithQr, BillPrintData, OrderRecord, PaidMethod } from '@/lib/types';

interface AdminBillModalProps {
  accessToken: string;
  table: AdminTableWithQr | null;
  onClose: () => void;
  onChanged: (message: string) => void;
}

export function AdminBillModal({
  accessToken,
  table,
  onClose,
  onChanged,
}: AdminBillModalProps) {
  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Mode 1: Finalize bill preview state
  const [sessionOrders, setSessionOrders] = useState<OrderRecord[]>([]);
  const [serviceFeePercent, setServiceFeePercent] = useState(0);
  const [discountAmount, setDiscountAmount] = useState('0');
  const [discountReason, setDiscountReason] = useState('');
  const [forceFinalize, setForceFinalize] = useState(false);
  const [forceReason, setForceReason] = useState('');

  // Mode 2: Existing open bill view state
  const [billData, setBillData] = useState<BillPrintData | null>(null);
  const [qrUrl, setQrUrl] = useState<string | null>(null);
  const [voidReason, setVoidReason] = useState('');
  const [showVoid, setShowVoid] = useState(false);

  useEffect(() => {
    if (!table || !table.session_id) return;
    let cancelled = false;

    async function load() {
      setLoading(true);
      setError(null);
      setBillData(null);
      setQrUrl(null);
      setShowVoid(false);
      setVoidReason('');
      setDiscountAmount('0');
      setDiscountReason('');
      setForceFinalize(false);
      setForceReason('');

      try {
        if (table!.open_bill_id) {
          const printData = await fetchAdminBillPrintData(accessToken, table!.open_bill_id);
          if (cancelled) return;
          setBillData(printData);
          if (printData.vietqr?.payload) {
            const url = await QRCode.toDataURL(printData.vietqr.payload, {
              width: 240,
              margin: 1,
            });
            if (!cancelled) setQrUrl(url);
          }
        } else {
          const [orders, settings] = await Promise.all([
            fetchAdminOrders(accessToken, ['new', 'preparing', 'served']),
            fetchAdminSettings(accessToken).catch(() => ({ ordering_enabled: true, service_fee_percent: 0 })),
          ]);
          if (cancelled) return;
          setSessionOrders(orders.filter((o) => o.session_id === table!.session_id));
          setServiceFeePercent(settings.service_fee_percent ?? 0);
        }
      } catch (err) {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : 'Không thể tải dữ liệu hóa đơn.');
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    load();
    return () => {
      cancelled = true;
    };
  }, [table, accessToken]);

  if (!table || !table.session_id) return null;

  const tableLabel = `Bàn ${String(table.table_number).padStart(2, '0')}`;
  const unfinishedCount = sessionOrders.filter(
    (o) => o.status === 'new' || o.status === 'preparing'
  ).length;
  const subtotal = sessionOrders.reduce((s, o) => s + (o.total_amount ?? 0), 0);
  const parsedDiscount = Math.max(0, Number.parseInt(discountAmount, 10) || 0);
  const discountedBase = Math.max(0, subtotal - parsedDiscount);
  const serviceFeeAmt = Math.round((discountedBase * serviceFeePercent) / 100);
  const previewTotal = discountedBase + serviceFeeAmt;

  const handleFinalize = async (e: FormEvent) => {
    e.preventDefault();
    if (!table.session_id) return;
    setBusy(true);
    setError(null);
    try {
      const created = await finalizeAdminSessionBill(accessToken, table.session_id, {
        discount_amount: parsedDiscount,
        discount_reason: discountReason.trim(),
        force: forceFinalize,
        force_reason: forceReason.trim(),
      });
      const printData = await fetchAdminBillPrintData(accessToken, created.id);
      setBillData(printData);
      if (printData.vietqr?.payload) {
        const url = await QRCode.toDataURL(printData.vietqr.payload, { width: 240, margin: 1 });
        setQrUrl(url);
      }
      onChanged(`Đã chốt Bill #${created.bill_code} cho ${tableLabel}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể chốt bill.');
    } finally {
      setBusy(false);
    }
  };

  const handlePay = async (method: PaidMethod) => {
    if (!billData) return;
    setBusy(true);
    setError(null);
    try {
      await payAdminBill(accessToken, billData.bill_id, method);
      onChanged(
        `Đã thanh toán Bill #${billData.bill_code} (${method === 'cash' ? 'Tiền mặt' : 'Chuyển khoản'}) và đóng ${tableLabel}`
      );
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể xác nhận thanh toán.');
    } finally {
      setBusy(false);
    }
  };

  const handleVoid = async () => {
    if (!billData || !voidReason.trim()) return;
    setBusy(true);
    setError(null);
    try {
      await voidAdminBill(accessToken, billData.bill_id, voidReason.trim());
      onChanged(`Đã hủy Bill #${billData.bill_code} — có thể chốt lại cho ${tableLabel}`);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể hủy bill.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      className="print:hidden fixed inset-0 z-50 bg-stone-950/60 flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-lg max-h-[90vh] overflow-y-auto bg-white rounded-3xl p-6 space-y-4 shadow-2xl"
      >
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-xl font-extrabold text-stone-900 flex items-center gap-2">
            <Receipt className="w-5 h-5 text-brand-600" />
            <span>
              {billData ? `Bill #${billData.bill_code} • ${tableLabel}` : `Chốt bill • ${tableLabel}`}
            </span>
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="w-9 h-9 rounded-full bg-stone-100 flex items-center justify-center"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {error && (
          <div className="rounded-xl bg-red-50 border border-red-200 p-3 flex items-start gap-2 text-red-800 text-sm">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-red-600" />
            <p className="font-semibold">{error}</p>
          </div>
        )}

        {loading ? (
          <div className="py-10 text-center text-stone-500 font-semibold">Đang tải...</div>
        ) : billData ? (
          /* Mode 2: Finalized Bill Management Screen */
          <div className="space-y-4">
            <div className="rounded-2xl border border-stone-200 bg-stone-50 p-4 space-y-2 text-sm">
              {billData.items.map((item, idx) => (
                <div key={item.order_item_id ?? idx} className="flex justify-between gap-2">
                  <span className="font-semibold text-stone-800">
                    {item.quantity}× {item.name}
                  </span>
                  <span className="font-bold text-stone-900">{formatVND(item.line_total)}</span>
                </div>
              ))}
              <hr className="border-stone-300 my-2" />
              <div className="flex justify-between text-stone-600">
                <span>Tạm tính</span>
                <span className="font-bold">{formatVND(billData.subtotal)}</span>
              </div>
              {billData.discount_amount > 0 && (
                <div className="flex justify-between text-herb-700 font-bold">
                  <span>Giảm giá ({billData.discount_reason})</span>
                  <span>-{formatVND(billData.discount_amount)}</span>
                </div>
              )}
              {billData.service_fee_percent > 0 && (
                <div className="flex justify-between text-stone-600">
                  <span>Phí dịch vụ ({billData.service_fee_percent}%)</span>
                  <span className="font-bold">+{formatVND(billData.service_fee_amount)}</span>
                </div>
              )}
              <div className="flex justify-between text-lg font-extrabold text-brand-700 pt-1">
                <span>TỔNG</span>
                <span>{formatVND(billData.total)}</span>
              </div>
            </div>

            {billData.vietqr && qrUrl && (
              <div className="rounded-2xl border border-brand-200 bg-brand-50/40 p-3 flex items-center gap-4">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={qrUrl} alt="VietQR" className="w-24 h-24 rounded-xl bg-white p-1 border" />
                <div className="text-xs space-y-1 min-w-0">
                  <p className="font-extrabold text-stone-900">{billData.vietqr.bank_name}</p>
                  <p className="font-mono font-bold text-stone-700">{billData.vietqr.bank_account_number}</p>
                  <p className="font-mono text-brand-800 font-bold">ND: {billData.vietqr.transfer_content}</p>
                </div>
              </div>
            )}

            <div className="grid grid-cols-1 gap-2.5">
              <Link
                href={`/admin/bills/${billData.bill_id}/print`}
                target="_blank"
                className="h-11 rounded-xl bg-stone-900 hover:bg-stone-800 text-white font-extrabold text-sm inline-flex items-center justify-center gap-2"
              >
                <Printer className="w-4 h-4" />
                <span>In bill (Khổ 80mm)</span>
              </Link>

              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => handlePay('cash')}
                  className="h-12 rounded-xl bg-herb-700 hover:bg-herb-600 text-white font-extrabold text-sm inline-flex items-center justify-center gap-1.5 disabled:opacity-50"
                >
                  <Banknote className="w-4 h-4" />
                  <span>Đã TT (Tiền mặt)</span>
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => handlePay('transfer')}
                  className="h-12 rounded-xl bg-brand-600 hover:bg-brand-700 text-white font-extrabold text-sm inline-flex items-center justify-center gap-1.5 disabled:opacity-50"
                >
                  <CreditCard className="w-4 h-4" />
                  <span>Đã TT (Chuyển khoản)</span>
                </button>
              </div>

              {!showVoid ? (
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => setShowVoid(true)}
                  className="h-10 rounded-xl bg-red-50 hover:bg-red-100 border border-red-200 text-red-700 font-bold text-xs inline-flex items-center justify-center gap-1.5"
                >
                  <XCircle className="w-4 h-4" />
                  <span>Hủy bill để chốt lại</span>
                </button>
              ) : (
                <div className="space-y-2 pt-1">
                  <input
                    type="text"
                    value={voidReason}
                    onChange={(e) => setVoidReason(e.target.value)}
                    placeholder="Nhập lý do hủy bill..."
                    className="w-full h-10 px-3 rounded-xl border border-red-300 text-sm"
                  />
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => setShowVoid(false)}
                      className="flex-1 h-9 rounded-xl bg-stone-100 text-stone-700 font-bold text-xs"
                    >
                      Đóng
                    </button>
                    <button
                      type="button"
                      disabled={busy || !voidReason.trim()}
                      onClick={handleVoid}
                      className="flex-1 h-9 rounded-xl bg-red-600 text-white font-bold text-xs disabled:opacity-50"
                    >
                      Xác nhận hủy bill
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        ) : (
          /* Mode 1: Finalize Bill Preview & Discount Form */
          <form onSubmit={handleFinalize} className="space-y-4">
            {sessionOrders.length === 0 ? (
              <p className="text-sm text-stone-600 py-4 text-center font-semibold">
                Phiên bàn này chưa có đơn nào để chốt bill.
              </p>
            ) : (
              <>
                <div className="rounded-2xl border border-stone-200 bg-stone-50 p-3.5 space-y-1.5 max-h-48 overflow-y-auto text-sm">
                  {sessionOrders.flatMap((o) =>
                    (o.order_items ?? []).map((oi, idx) => (
                      <div key={oi.id ?? `${o.id}-${idx}`} className="flex justify-between gap-2">
                        <span className="font-semibold text-stone-800">
                          {oi.quantity}× {oi.menu_items?.name ?? 'Món ăn'}
                        </span>
                        <span className="font-bold text-stone-900">
                          {formatVND(oi.line_total ?? 0)}
                        </span>
                      </div>
                    ))
                  )}
                </div>

                {unfinishedCount > 0 && (
                  <div className="rounded-xl bg-amber-50 border border-amber-300 p-3 space-y-2 text-xs text-amber-950">
                    <p className="font-bold">
                      Cảnh báo: Còn {unfinishedCount} đơn ở trạng thái Mới / Đang làm.
                    </p>
                    <label className="flex items-center gap-2 font-semibold">
                      <input
                        type="checkbox"
                        checked={forceFinalize}
                        onChange={(e) => setForceFinalize(e.target.checked)}
                        className="w-4 h-4 accent-brand-600"
                      />
                      <span>Ép chốt bill ngay (bắt buộc nhập lý do)</span>
                    </label>
                    {forceFinalize && (
                      <input
                        type="text"
                        required
                        value={forceReason}
                        onChange={(e) => setForceReason(e.target.value)}
                        placeholder="Lý do ép chốt bill..."
                        className="w-full h-9 px-3 rounded-lg border border-amber-400 bg-white text-sm"
                      />
                    )}
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-bold text-stone-600 mb-1">
                      Giảm giá (VNĐ)
                    </label>
                    <input
                      type="number"
                      min={0}
                      max={subtotal}
                      step={1000}
                      value={discountAmount}
                      onChange={(e) => setDiscountAmount(e.target.value)}
                      className="w-full h-10 px-3 rounded-xl border border-stone-300 text-sm font-bold"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-stone-600 mb-1">
                      Lý do giảm giá {parsedDiscount > 0 ? '(bắt buộc)' : '(nếu có)'}
                    </label>
                    <input
                      type="text"
                      required={parsedDiscount > 0}
                      value={discountReason}
                      onChange={(e) => setDiscountReason(e.target.value)}
                      placeholder="Ví dụ: Khách quen / khuyến mãi"
                      className="w-full h-10 px-3 rounded-xl border border-stone-300 text-sm"
                    />
                  </div>
                </div>

                <div className="rounded-2xl bg-stone-900 text-white p-4 space-y-1 text-sm">
                  <div className="flex justify-between text-stone-300">
                    <span>Tạm tính</span>
                    <span>{formatVND(subtotal)}</span>
                  </div>
                  {parsedDiscount > 0 && (
                    <div className="flex justify-between text-emerald-300">
                      <span>Giảm giá</span>
                      <span>-{formatVND(parsedDiscount)}</span>
                    </div>
                  )}
                  {serviceFeePercent > 0 && (
                    <div className="flex justify-between text-stone-300">
                      <span>Phí dịch vụ ({serviceFeePercent}%)</span>
                      <span>+{formatVND(serviceFeeAmt)}</span>
                    </div>
                  )}
                  <div className="flex justify-between text-lg font-extrabold text-amber-300 pt-1.5 border-t border-stone-700">
                    <span>TỔNG DỰ KIẾN</span>
                    <span>{formatVND(previewTotal)}</span>
                  </div>
                </div>

                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={onClose}
                    className="h-11 px-4 rounded-xl bg-stone-100 font-bold text-sm"
                  >
                    Đóng
                  </button>
                  <button
                    type="submit"
                    disabled={
                      busy ||
                      (unfinishedCount > 0 && (!forceFinalize || !forceReason.trim())) ||
                      (parsedDiscount > 0 && !discountReason.trim())
                    }
                    className="h-11 px-5 rounded-xl bg-brand-600 hover:bg-brand-700 text-white font-extrabold text-sm disabled:opacity-50"
                  >
                    {busy ? 'Đang chốt bill...' : 'Xác nhận chốt bill'}
                  </button>
                </div>
              </>
            )}
          </form>
        )}
      </div>
    </div>
  );
}
