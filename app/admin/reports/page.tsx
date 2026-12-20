'use client';

import { useCallback, useEffect, useState } from 'react';
import {
  AlertCircle,
  BarChart3,
  Calendar,
  CheckCircle2,
  DollarSign,
  RefreshCw,
  ShoppingBag,
  TrendingUp,
  XCircle,
} from 'lucide-react';
import { useAdminAuth } from '@/components/AdminGuard';
import { fetchAdminDailyReport } from '@/lib/api-client';
import { formatVND } from '@/lib/format';
import type { DailyReport } from '@/lib/types';

function todayHoChiMinhDate(): string {
  const now = new Date();
  const hcm = new Date(now.getTime() + 7 * 60 * 60 * 1000);
  return hcm.toISOString().slice(0, 10);
}

export default function AdminReportsPage() {
  const { session } = useAdminAuth();
  const [selectedDate, setSelectedDate] = useState<string>(todayHoChiMinhDate);
  const [report, setReport] = useState<DailyReport | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadReport = useCallback(
    async (dateStr: string) => {
      setLoading(true);
      setError(null);
      try {
        const data = await fetchAdminDailyReport(session.accessToken, dateStr);
        setReport(data);
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Không thể tải báo cáo ngày.');
      } finally {
        setLoading(false);
      }
    },
    [session.accessToken]
  );

  useEffect(() => {
    loadReport(selectedDate);
  }, [selectedDate, loadReport]);

  const maxHourRev = Math.max(
    1,
    ...(report?.hourly_revenue ?? []).map((h) => h.revenue)
  );
  const maxItemQty = Math.max(1, ...(report?.top_items ?? []).map((i) => i.quantity));

  return (
    <main className="max-w-[1400px] mx-auto px-4 sm:px-6 py-6 space-y-6">
      {/* Header & Date Picker */}
      <div className="bg-white rounded-2xl border border-stone-200 px-5 py-4 shadow-sm flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold text-stone-900 flex items-center gap-2">
            <BarChart3 className="w-6 h-6 text-brand-600" />
            <span>Báo cáo doanh thu theo ngày</span>
          </h1>
          <p className="text-sm text-stone-500 mt-0.5">
            Múi giờ chuẩn <code className="font-mono text-xs bg-stone-100 px-1.5 py-0.5 rounded">Asia/Ho_Chi_Minh</code> • Doanh thu tính từ đơn đã thanh toán (paid)
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <div className="relative flex items-center">
            <Calendar className="w-4 h-4 text-stone-500 absolute left-3 pointer-events-none" />
            <input
              type="date"
              aria-label="Chọn ngày báo cáo"
              value={selectedDate}
              onChange={(e) => setSelectedDate(e.target.value)}
              className="h-11 pl-9 pr-3.5 rounded-xl border border-stone-300 bg-white text-sm font-bold text-stone-900 focus:outline-none focus:ring-2 focus:ring-brand-500"
            />
          </div>
          <button
            type="button"
            onClick={() => loadReport(selectedDate)}
            disabled={loading}
            className="h-11 px-4 rounded-xl bg-stone-900 hover:bg-stone-800 text-white font-bold text-sm inline-flex items-center gap-2 transition"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
            <span>Tải lại</span>
          </button>
        </div>
      </div>

      {error && (
        <div className="rounded-2xl bg-red-50 border border-red-200 p-4 flex items-center gap-3 text-red-800 font-semibold text-sm">
          <AlertCircle className="w-5 h-5 shrink-0 text-red-600" />
          <span>{error}</span>
        </div>
      )}

      {loading && !report ? (
        <div className="bg-white rounded-2xl border border-stone-200 p-10 text-center text-stone-500 font-semibold">
          Đang tổng hợp báo cáo ngày {selectedDate}...
        </div>
      ) : report ? (
        <>
          {/* 4 KPI cards */}
          <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bg-white rounded-2xl border border-stone-200 p-5 shadow-sm">
              <div className="flex items-center justify-between">
                <span className="text-sm font-bold text-stone-500">Tổng doanh thu (Paid)</span>
                <div className="w-10 h-10 rounded-xl bg-herb-100 text-herb-700 flex items-center justify-center">
                  <DollarSign className="w-5 h-5" />
                </div>
              </div>
              <p className="text-3xl font-extrabold text-herb-700 mt-2">
                {formatVND(report.total_revenue)}
              </p>
              <p className="text-xs font-semibold text-stone-500 mt-1">Ngày {report.date}</p>
            </div>

            <div className="bg-white rounded-2xl border border-stone-200 p-5 shadow-sm">
              <div className="flex items-center justify-between">
                <span className="text-sm font-bold text-stone-500">Đơn đã thanh toán</span>
                <div className="w-10 h-10 rounded-xl bg-brand-100 text-brand-700 flex items-center justify-center">
                  <CheckCircle2 className="w-5 h-5" />
                </div>
              </div>
              <p className="text-3xl font-extrabold text-stone-900 mt-2">
                {report.paid_order_count}
              </p>
              <p className="text-xs font-semibold text-stone-500 mt-1">Đơn hoàn tất thanh toán</p>
            </div>

            <div className="bg-white rounded-2xl border border-stone-200 p-5 shadow-sm">
              <div className="flex items-center justify-between">
                <span className="text-sm font-bold text-stone-500">Tổng số đơn</span>
                <div className="w-10 h-10 rounded-xl bg-amber-100 text-amber-800 flex items-center justify-center">
                  <ShoppingBag className="w-5 h-5" />
                </div>
              </div>
              <p className="text-3xl font-extrabold text-stone-900 mt-2">
                {report.total_order_count}
              </p>
              <p className="text-xs font-semibold text-stone-500 mt-1">Bao gồm mọi trạng thái</p>
            </div>

            <div className="bg-white rounded-2xl border border-stone-200 p-5 shadow-sm">
              <div className="flex items-center justify-between">
                <span className="text-sm font-bold text-stone-500">Số đơn đã hủy</span>
                <div className="w-10 h-10 rounded-xl bg-red-100 text-red-700 flex items-center justify-center">
                  <XCircle className="w-5 h-5" />
                </div>
              </div>
              <p className="text-3xl font-extrabold text-red-700 mt-2">
                {report.cancelled_order_count}
              </p>
              <p className="text-xs font-semibold text-stone-500 mt-1">Không tính vào doanh thu</p>
            </div>
          </section>

          {/* Hourly Revenue Bar Chart */}
          <section className="bg-white rounded-2xl border border-stone-200 p-5 shadow-sm space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-lg font-extrabold text-stone-900">
                  Biểu đồ doanh thu theo giờ (0h – 23h)
                </h2>
                <p className="text-xs text-stone-500">
                  Cột hiển thị doanh thu các đơn đã thanh toán theo khung giờ Việt Nam
                </p>
              </div>
            </div>

            <div className="overflow-x-auto pb-2">
              <div className="min-w-[680px] h-60 flex items-end gap-1.5 pt-6 px-2 border-b border-stone-200">
                {report.hourly_revenue.map((bucket) => {
                  const pct = bucket.revenue > 0 ? Math.max(6, Math.round((bucket.revenue / maxHourRev) * 100)) : 2;
                  return (
                    <div
                      key={bucket.hour}
                      className="flex-1 flex flex-col items-center justify-end h-full group"
                      title={`${bucket.hour}:00 — ${formatVND(bucket.revenue)} (${bucket.order_count} đơn)`}
                    >
                      {bucket.revenue > 0 && (
                        <span className="text-[10px] font-bold text-brand-800 mb-1 whitespace-nowrap">
                          {Math.round(bucket.revenue / 1000)}k
                        </span>
                      )}
                      <div
                        className={`w-full rounded-t-md transition-all ${
                          bucket.revenue > 0
                            ? 'bg-gradient-to-t from-brand-600 to-amber-400 group-hover:from-brand-700'
                            : 'bg-stone-200'
                        }`}
                        style={{ height: `${pct}%` }}
                      />
                      <span className="text-[11px] font-bold text-stone-500 mt-1.5">
                        {String(bucket.hour).padStart(2, '0')}h
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          </section>

          {/* Top 10 Selling Items */}
          <section className="bg-white rounded-2xl border border-stone-200 p-5 shadow-sm space-y-4">
            <h2 className="text-lg font-extrabold text-stone-900 flex items-center gap-2">
              <TrendingUp className="w-5 h-5 text-brand-600" />
              <span>Top 10 món bán chạy ngày {report.date}</span>
            </h2>

            {report.top_items.length === 0 ? (
              <p className="text-sm text-stone-500 py-6 text-center font-semibold">
                Chưa có đơn đã thanh toán nào trong ngày {report.date}.
              </p>
            ) : (
              <div className="space-y-3">
                {report.top_items.map((item, idx) => {
                  const maxRev = Math.max(...report.top_items.map((t) => t.revenue), 1);
                  const pct =
                    item.revenue > 0
                      ? Math.max(8, Math.round((item.revenue / maxRev) * 100))
                      : Math.max(8, Math.round((item.quantity / maxItemQty) * 100));
                  const isWeight = item.sale_unit === 'weight' && (item.total_weight_g ?? 0) > 0;
                  const qtyLabel = isWeight
                    ? `${(item.total_weight_kg ?? (item.total_weight_g ?? 0) / 1000).toFixed(2).replace(/\.?0+$/, '')} kg`
                    : `${item.quantity} phần`;
                  return (
                    <div key={item.menu_item_id} className="space-y-1">
                      <div className="flex items-center justify-between gap-2 text-sm">
                        <span className="font-bold text-stone-900">
                          <span className="inline-flex w-6 h-6 rounded-lg bg-brand-100 text-brand-800 text-xs font-extrabold items-center justify-center mr-2">
                            {idx + 1}
                          </span>
                          {item.name}
                        </span>
                        <span className="font-extrabold text-brand-700 shrink-0">
                          {qtyLabel} • {formatVND(item.revenue)}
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
          </section>
        </>
      ) : null}
    </main>
  );
}
