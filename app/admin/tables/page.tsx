'use client';

import { useCallback, useEffect, useState, type FormEvent } from 'react';
import Link from 'next/link';
import QRCode from 'qrcode';
import {
  AlertCircle,
  CheckCircle2,
  Download,
  ExternalLink,
  Plus,
  Printer,
  RefreshCw,
  RotateCcw,
  Trash2,
} from 'lucide-react';
import { useAdminAuth } from '@/components/AdminGuard';
import {
  createAdminTable,
  deleteAdminTable,
  fetchAdminTables,
  rotateAdminTableToken,
} from '@/lib/api-client';
import type { AdminTable } from '@/lib/types';

export default function AdminTablesPage() {
  const { session } = useAdminAuth();
  const [tables, setTables] = useState<AdminTable[]>([]);
  const [qrMap, setQrMap] = useState<Record<string, string>>({});
  const [baseUrl, setBaseUrl] = useState('');
  const [newTableNumber, setNewTableNumber] = useState('');
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  const notify = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 3000);
  };

  useEffect(() => {
    if (typeof window !== 'undefined') {
      setBaseUrl(window.location.origin);
    }
  }, []);

  const loadTables = useCallback(async () => {
    setLoading(true);
    try {
      const list = await fetchAdminTables(session.accessToken);
      setTables(list);
      const maxNum = list.reduce((m, t) => Math.max(m, t.table_number), 0);
      setNewTableNumber(String(maxNum + 1));
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể tải danh sách bàn.');
    } finally {
      setLoading(false);
    }
  }, [session.accessToken]);

  useEffect(() => {
    loadTables();
  }, [loadTables]);

  // Generate QR data URLs whenever tables or baseUrl change
  useEffect(() => {
    if (!baseUrl || tables.length === 0) return;
    let cancelled = false;
    const cleanBase = baseUrl.replace(/\/$/, '');

    async function buildQrs() {
      const entries = await Promise.all(
        tables.map(async (table) => {
          const url = `${cleanBase}/b/${table.token}`;
          const dataUrl = await QRCode.toDataURL(url, {
            width: 360,
            margin: 2,
            color: { dark: '#1C1917', light: '#FFFFFF' },
          });
          return [table.id, dataUrl] as const;
        })
      );
      if (!cancelled) {
        setQrMap(Object.fromEntries(entries));
      }
    }

    buildQrs();
    return () => {
      cancelled = true;
    };
  }, [tables, baseUrl]);

  const handleAddTable = async (e: FormEvent) => {
    e.preventDefault();
    const num = Number.parseInt(newTableNumber, 10);
    if (!Number.isInteger(num) || num < 1) {
      setError('Số bàn phải là số nguyên dương.');
      return;
    }
    setBusyId('add');
    setError(null);
    try {
      await createAdminTable(session.accessToken, num);
      notify(`Đã thêm Bàn ${String(num).padStart(2, '0')}`);
      await loadTables();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể thêm bàn mới.');
    } finally {
      setBusyId(null);
    }
  };

  const handleRotateToken = async (table: AdminTable) => {
    if (
      !confirm(
        `Xoay token mới cho Bàn ${String(table.table_number).padStart(2, '0')}?\nMã QR cũ in trước đó sẽ ngừng hoạt động ngay lập tức.`
      )
    ) {
      return;
    }
    setBusyId(table.id);
    setError(null);
    try {
      await rotateAdminTableToken(session.accessToken, table.id);
      notify(`Đã xoay token & cập nhật mã QR Bàn ${String(table.table_number).padStart(2, '0')}`);
      await loadTables();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể xoay token bàn.');
    } finally {
      setBusyId(null);
    }
  };

  const handleDeleteTable = async (table: AdminTable) => {
    if (
      !confirm(
        `Xóa Bàn ${String(table.table_number).padStart(2, '0')}? (Không thể xóa bàn đã có order/yêu cầu)`
      )
    ) {
      return;
    }
    setBusyId(table.id);
    setError(null);
    try {
      await deleteAdminTable(session.accessToken, table.id);
      notify(`Đã xóa Bàn ${String(table.table_number).padStart(2, '0')}`);
      await loadTables();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Không thể xóa bàn này (đang có order hoặc yêu cầu phục vụ).'
      );
    } finally {
      setBusyId(null);
    }
  };

  const handleDownloadQrPng = async (table: AdminTable) => {
    const cleanBase = baseUrl.replace(/\/$/, '');
    const targetUrl = `${cleanBase}/b/${table.token}`;
    const qrDataUrl = await QRCode.toDataURL(targetUrl, {
      width: 560,
      margin: 2,
      color: { dark: '#1C1917', light: '#FFFFFF' },
    });

    // Compose a clean printable card PNG with table number
    const canvas = document.createElement('canvas');
    canvas.width = 680;
    canvas.height = 860;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.fillStyle = '#FFFBF5';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    ctx.fillStyle = '#D9480F';
    ctx.fillRect(0, 0, canvas.width, 130);

    ctx.fillStyle = '#FFFFFF';
    ctx.font = 'bold 34px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('ỐC ĐÊM SÀI GÒN', canvas.width / 2, 62);
    ctx.font = '600 22px sans-serif';
    ctx.fillText('QUÉT MÃ QR ĐỂ GỌI MÓN TẠI BÀN', canvas.width / 2, 102);

    const img = new Image();
    img.onload = () => {
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(60, 165, 560, 560);
      ctx.drawImage(img, 60, 165, 560, 560);

      ctx.fillStyle = '#1C1917';
      ctx.font = 'bold 58px sans-serif';
      ctx.fillText(`BÀN ${String(table.table_number).padStart(2, '0')}`, canvas.width / 2, 800);

      const link = document.createElement('a');
      link.download = `QR-Ban-${String(table.table_number).padStart(2, '0')}.png`;
      link.href = canvas.toDataURL('image/png');
      link.click();
    };
    img.src = qrDataUrl;
  };

  const cleanBase = baseUrl.replace(/\/$/, '');

  return (
    <main className="max-w-[1400px] mx-auto px-4 sm:px-6 py-6 space-y-6 print:max-w-none print:p-0">
      {/* Screen-only controls */}
      <div className="print:hidden space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-extrabold text-stone-900">Quản lý Bàn & Mã QR</h1>
            <p className="text-sm text-stone-500 mt-0.5">
              Tổng cộng {tables.length} bàn • Xoay token khi cần vô hiệu hóa mã QR cũ
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={loadTables}
              className="h-11 px-4 rounded-xl bg-white hover:bg-stone-50 border border-stone-300 text-stone-800 font-bold text-sm inline-flex items-center gap-2"
            >
              <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
              <span>Làm mới</span>
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              disabled={tables.length === 0}
              className="h-11 px-5 rounded-xl bg-brand-600 hover:bg-brand-700 text-white font-extrabold text-sm inline-flex items-center gap-2 shadow transition disabled:opacity-50"
            >
              <Printer className="w-4 h-4" />
              <span>In tất cả QR (Khổ A4)</span>
            </button>
          </div>
        </div>

        {/* Add table + Base URL bar */}
        <div className="bg-white rounded-2xl border border-stone-200 p-4 shadow-sm flex flex-col lg:flex-row lg:items-end justify-between gap-4">
          <div className="flex-1 max-w-xl">
            <label htmlFor="qr-base-url" className="block text-xs font-bold text-stone-500 uppercase mb-1">
              Tên miền / Base URL gắn trong mã QR
            </label>
            <input
              id="qr-base-url"
              type="url"
              value={baseUrl}
              onChange={(e) => setBaseUrl(e.target.value)}
              placeholder="https://ten-mien-quan-oc.vercel.app"
              className="w-full h-11 px-3.5 rounded-xl border border-stone-300 text-sm font-mono"
            />
          </div>

          <form onSubmit={handleAddTable} className="flex items-end gap-2.5">
            <div>
              <label htmlFor="new-table-num" className="block text-xs font-bold text-stone-500 uppercase mb-1">
                Số bàn mới
              </label>
              <input
                id="new-table-num"
                type="number"
                min={1}
                required
                value={newTableNumber}
                onChange={(e) => setNewTableNumber(e.target.value)}
                className="w-28 h-11 px-3.5 rounded-xl border border-stone-300 text-base font-bold"
              />
            </div>
            <button
              type="submit"
              disabled={busyId === 'add'}
              className="h-11 px-4 rounded-xl bg-stone-900 hover:bg-stone-800 text-white font-bold text-sm inline-flex items-center gap-1.5"
            >
              <Plus className="w-4 h-4" />
              <span>Thêm bàn</span>
            </button>
          </form>
        </div>

        {error && (
          <div className="rounded-2xl bg-red-50 border border-red-200 p-4 flex items-center gap-3 text-red-800 font-semibold text-sm">
            <AlertCircle className="w-5 h-5 shrink-0 text-red-600" />
            <span>{error}</span>
          </div>
        )}
      </div>

      {/* Screen Grid of Tables */}
      {loading ? (
        <div className="print:hidden bg-white rounded-2xl border border-stone-200 p-10 text-center text-stone-500 font-semibold">
          Đang tải danh sách bàn...
        </div>
      ) : (
        <div className="print:hidden grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
          {tables.map((table) => {
            const qrSrc = qrMap[table.id];
            const isBusy = busyId === table.id;
            const tableLabel = `Bàn ${String(table.table_number).padStart(2, '0')}`;
            return (
              <article
                key={table.id}
                className="bg-white rounded-2xl border border-stone-200 shadow-sm overflow-hidden flex flex-col"
              >
                <div className="px-4 py-3 bg-stone-900 text-white flex items-center justify-between">
                  <h2 className="text-xl font-extrabold">{tableLabel}</h2>
                  <Link
                    href={`/b/${table.token}`}
                    target="_blank"
                    className="text-xs font-bold text-amber-300 hover:text-amber-200 inline-flex items-center gap-1"
                  >
                    <span>Mở thử</span>
                    <ExternalLink className="w-3.5 h-3.5" />
                  </Link>
                </div>

                <div className="p-4 flex flex-col items-center">
                  <div className="w-44 h-44 rounded-xl border border-stone-200 bg-white p-2 flex items-center justify-center">
                    {qrSrc ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={qrSrc} alt={`QR ${tableLabel}`} className="w-full h-full" />
                    ) : (
                      <span className="text-xs text-stone-400">Đang tạo QR...</span>
                    )}
                  </div>
                  <p className="mt-2.5 text-[11px] font-mono text-stone-500 break-all text-center line-clamp-1">
                    {table.token}
                  </p>
                </div>

                <div className="px-3.5 py-3 bg-stone-50 border-t border-stone-200 grid grid-cols-3 gap-2 mt-auto">
                  <button
                    type="button"
                    onClick={() => handleDownloadQrPng(table)}
                    className="h-10 rounded-xl bg-brand-600 hover:bg-brand-700 text-white font-bold text-xs inline-flex items-center justify-center gap-1"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Tải QR</span>
                  </button>
                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() => handleRotateToken(table)}
                    className="h-10 rounded-xl bg-white hover:bg-amber-50 border border-stone-300 text-stone-800 font-bold text-xs inline-flex items-center justify-center gap-1 disabled:opacity-50"
                  >
                    <RotateCcw className="w-3.5 h-3.5 text-amber-700" />
                    <span>Xoay</span>
                  </button>
                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() => handleDeleteTable(table)}
                    className="h-10 rounded-xl bg-white hover:bg-red-50 border border-red-200 text-red-700 font-bold text-xs inline-flex items-center justify-center gap-1 disabled:opacity-50"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Xóa</span>
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Dedicated A4 Print Grid (visible ONLY when printing) */}
      <section className="hidden print:block">
        <div className="grid grid-cols-3 gap-4">
          {tables.map((table) => {
            const qrSrc = qrMap[table.id];
            const label = `BÀN ${String(table.table_number).padStart(2, '0')}`;
            return (
              <div
                key={`print-${table.id}`}
                style={{ breakInside: 'avoid', pageBreakInside: 'avoid' }}
                className="border-2 border-stone-900 rounded-2xl p-3 flex flex-col items-center text-center bg-white"
              >
                <p className="text-xs font-extrabold tracking-wider text-brand-700 uppercase">
                  Ốc Đêm Sài Gòn
                </p>
                <p className="text-2xl font-black text-stone-950 mt-0.5">{label}</p>
                <div className="my-2 w-40 h-40 flex items-center justify-center">
                  {qrSrc && (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={qrSrc} alt={label} className="w-full h-full" />
                  )}
                </div>
                <p className="text-xs font-bold text-stone-800">Quét QR để gọi món tại bàn</p>
                <p className="text-[9px] font-mono text-stone-500 mt-0.5 truncate max-w-full">
                  {cleanBase}/b/{table.token.slice(0, 8)}…
                </p>
              </div>
            );
          })}
        </div>
      </section>

      {toast && (
        <div className="print:hidden fixed bottom-6 right-6 z-50 bg-stone-900 text-white px-4 py-3 rounded-2xl shadow-xl text-sm font-bold flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 text-amber-300" />
          <span>{toast}</span>
        </div>
      )}
    </main>
  );
}
