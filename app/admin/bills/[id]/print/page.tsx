'use client';

import { use, useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import QRCode from 'qrcode';
import {
  AlertCircle,
  ArrowLeft,
  Banknote,
  CheckCircle2,
  CreditCard,
  Printer,
  XCircle,
} from 'lucide-react';
import { useAdminAuth } from '@/components/AdminGuard';
import {
  fetchAdminBillPrintData,
  payAdminBill,
  voidAdminBill,
} from '@/lib/api-client';
import { formatTime, formatVND } from '@/lib/format';
import type { BillPrintData, PaidMethod } from '@/lib/types';

export default function AdminBillPrintPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = use(params);
  const { session } = useAdminAuth();
  const [data, setData] = useState<BillPrintData | null>(null);
  const [qrDataUrl, setQrDataUrl] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [voidReason, setVoidReason] = useState('');
  const [showVoidBox, setShowVoidBox] = useState(false);

  const loadBill = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetchAdminBillPrintData(session.accessToken, id);
      setData(res);
      if (res.vietqr?.payload) {
        const url = await QRCode.toDataURL(res.vietqr.payload, {
          width: 320,
          margin: 1,
          errorCorrectionLevel: 'M',
        });
        setQrDataUrl(url);
      } else {
        setQrDataUrl(null);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể tải dữ liệu in bill.');
    } finally {
      setLoading(false);
    }
  }, [session.accessToken, id]);

  useEffect(() => {
    loadBill();
  }, [loadBill]);

  const handlePay = async (method: PaidMethod) => {
    if (!data) return;
    setBusy(true);
    setError(null);
    try {
      await payAdminBill(session.accessToken, data.bill_id, method);
      await loadBill();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể xác nhận thanh toán.');
    } finally {
      setBusy(false);
    }
  };

  const handleVoid = async () => {
    if (!data || !voidReason.trim()) return;
    setBusy(true);
    setError(null);
    try {
      await voidAdminBill(session.accessToken, data.bill_id, voidReason.trim());
      setShowVoidBox(false);
      setVoidReason('');
      await loadBill();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể hủy bill.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <main className="min-h-screen bg-stone-100 py-6 px-4 print:bg-white print:p-0">
      <style jsx global>{`
        @media print {
          @page {
            size: 80mm auto;
            margin: 0;
          }
          html,
          body {
            width: 80mm;
            margin: 0 !important;
            padding: 0 !important;
            background: #ffffff !important;
            color: #000000 !important;
            -webkit-print-color-adjust: exact;
            print-color-adjust: exact;
          }
        }
      `}</style>

      {/* Screen-only toolbar */}
      <div className="print:hidden max-w-md mx-auto mb-4 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <Link
            href="/admin/tables"
            className="h-10 px-3.5 rounded-xl bg-white border border-stone-300 text-stone-800 text-sm font-bold inline-flex items-center gap-1.5 hover:bg-stone-50"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Quay lại Bàn</span>
          </Link>

          <button
            type="button"
            disabled={!data}
            onClick={() => window.print()}
            className="h-10 px-4 rounded-xl bg-stone-900 hover:bg-stone-800 text-white text-sm font-extrabold inline-flex items-center gap-1.5 shadow disabled:opacity-50"
          >
            <Printer className="w-4 h-4" />
            <span>In bill (80mm)</span>
          </button>
        </div>

        {error && (
          <div className="rounded-xl bg-red-50 border border-red-200 p-3 flex items-start gap-2 text-red-800 text-sm">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <p className="font-semibold">{error}</p>
          </div>
        )}

        {data && data.status === 'open' && (
          <div className="bg-white rounded-2xl border border-stone-200 p-4 shadow-sm space-y-3">
            <p className="text-xs font-extrabold uppercase tracking-wider text-stone-500">
              Thao tác thu ngân — Bill #{data.bill_code}
            </p>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                disabled={busy}
                onClick={() => handlePay('cash')}
                className="h-11 rounded-xl bg-herb-700 hover:bg-herb-600 text-white font-extrabold text-sm inline-flex items-center justify-center gap-1.5 disabled:opacity-50"
              >
                <Banknote className="w-4 h-4" />
                <span>Đã TT (Tiền mặt)</span>
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => handlePay('transfer')}
                className="h-11 rounded-xl bg-brand-600 hover:bg-brand-700 text-white font-extrabold text-sm inline-flex items-center justify-center gap-1.5 disabled:opacity-50"
              >
                <CreditCard className="w-4 h-4" />
                <span>Đã TT (Chuyển khoản)</span>
              </button>
            </div>
            {!showVoidBox ? (
              <button
                type="button"
                disabled={busy}
                onClick={() => setShowVoidBox(true)}
                className="w-full h-10 rounded-xl bg-red-50 hover:bg-red-100 border border-red-200 text-red-700 font-bold text-xs inline-flex items-center justify-center gap-1.5"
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
                    onClick={() => setShowVoidBox(false)}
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
        )}

        {data && data.status === 'paid' && (
          <div className="rounded-xl bg-herb-100 border border-teal-200 p-3 text-herb-700 text-sm font-bold flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>
              Đã thanh toán ({data.paid_method === 'cash' ? 'Tiền mặt' : 'Chuyển khoản'})
              {data.paid_at ? ` lúc ${formatTime(data.paid_at)}` : ''}
            </span>
          </div>
        )}
      </div>

      {/* 80mm Thermal Receipt Container */}
      {loading ? (
        <div className="max-w-md mx-auto bg-white rounded-2xl p-8 text-center text-stone-500 font-semibold">
          Đang tải hóa đơn...
        </div>
      ) : data ? (
        <article className="mx-auto w-[80mm] bg-white text-black px-3 py-4 shadow-md print:shadow-none print:w-[80mm] print:px-[3mm] print:py-[3mm] font-sans text-[12px] leading-snug">
          {/* Header */}
          <div className="text-center border-b border-dashed border-black pb-2.5">
            <h1 className="text-[20px] font-black tracking-tight">{data.shop_name}</h1>
            <p className="text-[11px] font-semibold mt-0.5">HÓA ĐƠN THANH TOÁN</p>
            <div className="mt-1.5 flex items-center justify-between text-[12px] font-bold">
              <span>Bàn {String(data.table_number).padStart(2, '0')}</span>
              <span>Bill #{data.bill_code}</span>
            </div>
            <p className="text-[11px] mt-0.5">
              {data.bill_date} • {formatTime(data.created_at)}
            </p>
          </div>

          {/* Items table */}
          <table className="w-full mt-2.5 border-collapse text-[12px]">
            <thead>
              <tr className="border-b border-dashed border-black text-left">
                <th className="py-1 font-bold">Món</th>
                <th className="py-1 font-bold text-center w-8">SL</th>
                <th className="py-1 font-bold text-right">Thành tiền</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-dotted divide-stone-400">
              {data.items.map((item, idx) => (
                <tr key={item.order_item_id ?? idx}>
                  <td className="py-1.5 pr-1 align-top">
                    <p className="font-bold">{item.name}</p>
                    {Array.isArray(item.selected_options) && item.selected_options.length > 0 && (
                      <p className="text-[10px]">
                        {item.selected_options.map((o) => o.name).join(', ')}
                      </p>
                    )}
                    {item.note && <p className="text-[10px] italic">({item.note})</p>}
                  </td>
                  <td className="py-1.5 text-center align-top font-bold">{item.quantity}</td>
                  <td className="py-1.5 text-right align-top font-bold whitespace-nowrap">
                    {formatVND(item.line_total)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>

          {/* Totals */}
          <div className="mt-2.5 pt-2 border-t border-dashed border-black space-y-1 text-[12px]">
            <div className="flex justify-between">
              <span>Tạm tính</span>
              <span className="font-bold">{formatVND(data.subtotal)}</span>
            </div>
            {data.discount_amount > 0 && (
              <div className="flex justify-between">
                <span>
                  Giảm giá{data.discount_reason ? ` (${data.discount_reason})` : ''}
                </span>
                <span className="font-bold">-{formatVND(data.discount_amount)}</span>
              </div>
            )}
            {data.service_fee_percent > 0 && (
              <div className="flex justify-between">
                <span>Phí dịch vụ ({data.service_fee_percent}%)</span>
                <span className="font-bold">+{formatVND(data.service_fee_amount)}</span>
              </div>
            )}
            <div className="flex justify-between items-baseline pt-1.5 mt-1 border-t border-black text-[16px] font-black">
              <span>TỔNG</span>
              <span>{formatVND(data.total)}</span>
            </div>
          </div>

          {/* VietQR section (~50mm width) */}
          {data.vietqr && qrDataUrl && (
            <div className="mt-3 pt-2.5 border-t border-dashed border-black flex flex-col items-center text-center">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={qrDataUrl}
                alt="VietQR thanh toán"
                className="w-[50mm] h-[50mm] block"
              />
              <p className="text-[12px] font-extrabold mt-1">Quét mã để chuyển khoản</p>
              <p className="text-[11px] font-bold mt-0.5">
                {data.vietqr.bank_name} • {data.vietqr.bank_account_number}
              </p>
              {data.vietqr.bank_account_name && (
                <p className="text-[11px] font-semibold">{data.vietqr.bank_account_name}</p>
              )}
              <p className="text-[11px] font-mono mt-0.5">
                ND: {data.vietqr.transfer_content}
              </p>
            </div>
          )}

          {/* Footer thank you */}
          <div className="mt-3 pt-2 border-t border-dashed border-black text-center text-[11px]">
            <p className="font-bold">Cảm ơn quý khách đã ghé {data.shop_name}!</p>
            <p>Hẹn gặp lại quý khách lần sau.</p>
          </div>
        </article>
      ) : null}
    </main>
  );
}
