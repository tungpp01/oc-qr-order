'use client';

import { useCallback, useEffect, useState, type FormEvent } from 'react';
import Link from 'next/link';
import QRCode from 'qrcode';
import {
  AlertCircle,
  CheckCircle2,
  DoorClosed,
  DoorOpen,
  Download,
  ExternalLink,
  Plus,
  Printer,
  Receipt,
  RefreshCw,
  RotateCcw,
  Trash2,
  X,
} from 'lucide-react';
import { AdminBillModal } from '@/components/AdminBillModal';
import { useAdminAuth } from '@/components/AdminGuard';
import {
  ApiClientError,
  closeAdminTableSession,
  createAdminTable,
  deleteAdminTable,
  fetchAdminTablesQr,
  openAdminTableSession,
  rotateAdminTableToken,
} from '@/lib/api-client';
import { formatTime } from '@/lib/format';
import { SHOP_NAME } from '@/lib/shop-config';
import type { AdminTableWithQr } from '@/lib/types';

export default function AdminTablesPage() {
  const { session } = useAdminAuth();
  const [tables, setTables] = useState<AdminTableWithQr[]>([]);
  const [qrMap, setQrMap] = useState<Record<string, string>>({});
  const [qrErrorMap, setQrErrorMap] = useState<Record<string, string>>({});
  const [newTableNumber, setNewTableNumber] = useState('');
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [forceCloseModal, setForceCloseModal] = useState<{
    table: AdminTableWithQr;
    reason: string;
  } | null>(null);
  const [billModalTable, setBillModalTable] = useState<AdminTableWithQr | null>(null);

  const notify = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 3000);
  };

  const loadTables = useCallback(async () => {
    setLoading(true);
    try {
      const list = await fetchAdminTablesQr(session.accessToken);
      setTables(list);
      const maxNum = list.reduce((m, t) => Math.max(m, t.table_number), 0);
      setNewTableNumber(String(maxNum + 1));
      setError(null);
    } catch (err) {
      setTables([]);
      setError(
        err instanceof Error
          ? err.message
          : 'Không thể tải danh sách bàn & URL QR từ máy chủ.'
      );
    } finally {
      setLoading(false);
    }
  }, [session.accessToken]);

  useEffect(() => {
    loadTables();
  }, [loadTables]);

  useEffect(() => {
    if (tables.length === 0) {
      setQrMap({});
      setQrErrorMap({});
      return;
    }

    let cancelled = false;

    async function buildQrs() {
      const nextMap: Record<string, string> = {};
      const nextErrors: Record<string, string> = {};

      await Promise.all(
        tables.map(async (table) => {
          if (!table.url) {
            nextErrors[table.id] = 'Máy chủ không trả về URL QR cho bàn này.';
            return;
          }
          try {
            const dataUrl = await QRCode.toDataURL(table.url, {
              width: 360,
              margin: 2,
              color: { dark: '#1C1917', light: '#FFFFFF' },
            });
            nextMap[table.id] = dataUrl;
          } catch (err) {
            nextErrors[table.id] =
              err instanceof Error
                ? `Lỗi tạo mã QR: ${err.message}`
                : 'Không thể tạo mã QR.';
          }
        })
      );

      if (!cancelled) {
        setQrMap(nextMap);
        setQrErrorMap(nextErrors);
      }
    }

    buildQrs();
    return () => {
      cancelled = true;
    };
  }, [tables]);

  const handleOpenTable = async (table: AdminTableWithQr) => {
    setBusyId(`sess-${table.id}`);
    setError(null);
    try {
      await openAdminTableSession(session.accessToken, table.id);
      notify(`Đã mở Bàn ${String(table.table_number).padStart(2, '0')}`);
      await loadTables();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể mở bàn.');
    } finally {
      setBusyId(null);
    }
  };

  const handleCloseTable = async (table: AdminTableWithQr) => {
    setBusyId(`sess-${table.id}`);
    setError(null);
    try {
      await closeAdminTableSession(session.accessToken, table.id);
      notify(`Đã đóng Bàn ${String(table.table_number).padStart(2, '0')}`);
      await loadTables();
    } catch (err) {
      if (err instanceof ApiClientError && err.status === 409) {
        setForceCloseModal({ table, reason: '' });
      } else {
        setError(err instanceof Error ? err.message : 'Không thể đóng bàn.');
      }
    } finally {
      setBusyId(null);
    }
  };

  const handleConfirmForceClose = async (e: FormEvent) => {
    e.preventDefault();
    if (!forceCloseModal) return;
    const trimmed = forceCloseModal.reason.trim();
    if (!trimmed) return;
    setBusyId(`sess-${forceCloseModal.table.id}`);
    setError(null);
    try {
      await closeAdminTableSession(session.accessToken, forceCloseModal.table.id, {
        force: true,
        reason: trimmed,
      });
      notify(
        `Đã ép đóng Bàn ${String(forceCloseModal.table.table_number).padStart(2, '0')}`
      );
      setForceCloseModal(null);
      await loadTables();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể ép đóng bàn.');
    } finally {
      setBusyId(null);
    }
  };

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

  const handleRotateToken = async (table: AdminTableWithQr) => {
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

  const handleDeleteTable = async (table: AdminTableWithQr) => {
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

  const handleDownloadQrPng = async (table: AdminTableWithQr) => {
    setError(null);
    setBusyId(`dl-${table.id}`);
    try {
      if (!table.url) {
        throw new Error('Thiếu URL QR từ máy chủ.');
      }
      const qrDataUrl = await QRCode.toDataURL(table.url, {
        width: 560,
        margin: 2,
        color: { dark: '#1C1917', light: '#FFFFFF' },
      });

      const img = await new Promise<HTMLImageElement>((resolve, reject) => {
        const el = new Image();
        el.onload = () => resolve(el);
        el.onerror = () => reject(new Error('Không thể tải ảnh mã QR để xuất PNG.'));
        el.src = qrDataUrl;
      });

      const canvas = document.createElement('canvas');
      canvas.width = 680;
      canvas.height = 860;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        throw new Error('Trình duyệt không hỗ trợ tạo ảnh PNG từ Canvas.');
      }

      ctx.fillStyle = '#FFFBF5';
      ctx.fillRect(0, 0, canvas.width, canvas.height);

      ctx.fillStyle = '#D9480F';
      ctx.fillRect(0, 0, canvas.width, 130);

      ctx.fillStyle = '#FFFFFF';
      ctx.font = 'bold 34px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(SHOP_NAME.toUpperCase(), canvas.width / 2, 62);
      ctx.font = '600 22px sans-serif';
      ctx.fillText('QUÉT MÃ QR ĐỂ GỌI MÓN TẠI BÀN', canvas.width / 2, 102);

      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(60, 165, 560, 560);
      ctx.drawImage(img, 60, 165, 560, 560);

      ctx.fillStyle = '#1C1917';
      ctx.font = 'bold 58px sans-serif';
      ctx.fillText(`BÀN ${String(table.table_number).padStart(2, '0')}`, canvas.width / 2, 800);

      const pngUrl = canvas.toDataURL('image/png');
      const link = document.createElement('a');
      link.download = `QR-Ban-${String(table.table_number).padStart(2, '0')}.png`;
      link.href = pngUrl;
      link.click();
    } catch (err) {
      setError(
        err instanceof Error
          ? `Không thể tải mã QR Bàn ${String(table.table_number).padStart(2, '0')}: ${err.message}`
          : 'Không thể tải ảnh mã QR PNG.'
      );
    } finally {
      setBusyId(null);
    }
  };

  const openCount = tables.filter((t) => t.is_open).length;

  return (
    <main className="max-w-[1400px] mx-auto px-4 sm:px-6 py-6 space-y-6 print:max-w-none print:p-0">
      <div className="print:hidden space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-extrabold text-stone-900">Quản lý Bàn, Phiên bàn & Mã QR</h1>
            <p className="text-sm text-stone-500 mt-0.5">
              {openCount}/{tables.length} bàn đang mở • Khách chỉ gửi được order khi bàn đang mở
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

        <div className="bg-white rounded-2xl border border-stone-200 p-4 shadow-sm flex flex-wrap items-end justify-between gap-4">
          <div className="text-sm text-stone-600">
            <p className="font-bold text-stone-800">Mở/Đóng phiên bàn & Xoay token bảo mật</p>
            <p className="text-xs text-stone-500 mt-0.5">
              Đóng bàn khi khách về sẽ tự chặn đặt món từ xa mà không cần in lại mã QR.
            </p>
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

      {loading ? (
        <div className="print:hidden bg-white rounded-2xl border border-stone-200 p-10 text-center text-stone-500 font-semibold">
          Đang tải danh sách bàn...
        </div>
      ) : tables.length === 0 ? (
        <div className="print:hidden bg-white rounded-2xl border border-stone-200 p-10 text-center text-stone-500 font-semibold">
          Không có dữ liệu bàn để hiển thị.
        </div>
      ) : (
        <div className="print:hidden grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
          {tables.map((table) => {
            const qrSrc = qrMap[table.id];
            const qrErr = qrErrorMap[table.id];
            const isBusy =
              busyId === table.id ||
              busyId === `dl-${table.id}` ||
              busyId === `sess-${table.id}`;
            const tableLabel = `Bàn ${String(table.table_number).padStart(2, '0')}`;
            const sessionStatus = table.session_status ?? (table.is_open ? 'active' : 'closed');
            const isOpen = sessionStatus === 'active' || sessionStatus === 'pending';
            const isPending = sessionStatus === 'pending';

            return (
              <article
                key={table.id}
                className={`bg-white rounded-2xl border-2 shadow-sm overflow-hidden flex flex-col ${
                  isPending
                    ? 'border-amber-500'
                    : isOpen
                      ? 'border-herb-600'
                      : 'border-stone-200'
                }`}
              >
                <div
                  className={`px-4 py-3 flex items-center justify-between ${
                    isPending
                      ? 'bg-amber-500 text-stone-950'
                      : isOpen
                        ? 'bg-herb-700 text-white'
                        : 'bg-stone-900 text-white'
                  }`}
                >
                  <div>
                    <h2 className="text-xl font-extrabold leading-tight">{tableLabel}</h2>
                    <p className="text-[11px] font-bold opacity-90">
                      {isPending
                        ? `Chờ xác nhận${table.opened_at ? ` • ${formatTime(table.opened_at)}` : ''}`
                        : isOpen
                          ? `Đang phục vụ${table.opened_at ? ` • ${formatTime(table.opened_at)}` : ''}`
                          : 'Đang đóng'}
                    </p>
                  </div>
                  <Link
                    href={`/b/${table.token}`}
                    target="_blank"
                    className={`text-xs font-bold inline-flex items-center gap-1 ${
                      isPending
                        ? 'text-stone-950 hover:underline'
                        : 'text-amber-200 hover:text-white'
                    }`}
                  >
                    <span>Mở thử</span>
                    <ExternalLink className="w-3.5 h-3.5" />
                  </Link>
                </div>

                {/* Open / Close Session primary button */}
                <div className="px-4 pt-3.5">
                  {isPending ? (
                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => handleOpenTable(table)}
                        className="h-11 rounded-xl bg-herb-700 hover:bg-herb-600 text-white font-extrabold text-xs sm:text-sm inline-flex items-center justify-center gap-1.5 shadow-sm transition disabled:opacity-50"
                      >
                        <DoorOpen className="w-4 h-4" />
                        <span>Xác nhận mở</span>
                      </button>
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => handleCloseTable(table)}
                        className="h-11 rounded-xl bg-amber-100 hover:bg-amber-200 border border-amber-300 text-amber-950 font-extrabold text-xs sm:text-sm inline-flex items-center justify-center gap-1.5 transition disabled:opacity-50"
                      >
                        <DoorClosed className="w-4 h-4" />
                        <span>Đóng bàn</span>
                      </button>
                    </div>
                  ) : isOpen ? (
                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => setBillModalTable(table)}
                        className={`h-11 rounded-xl font-extrabold text-xs sm:text-sm inline-flex items-center justify-center gap-1.5 transition disabled:opacity-50 ${
                          table.open_bill_id
                            ? 'bg-brand-600 hover:bg-brand-700 text-white shadow-sm'
                            : 'bg-stone-900 hover:bg-stone-800 text-white shadow-sm'
                        }`}
                      >
                        <Receipt className="w-4 h-4" />
                        <span>
                          {table.open_bill_code ? `Bill #${table.open_bill_code}` : 'Chốt bill'}
                        </span>
                      </button>
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => handleCloseTable(table)}
                        className="h-11 rounded-xl bg-amber-100 hover:bg-amber-200 border border-amber-300 text-amber-950 font-extrabold text-xs sm:text-sm inline-flex items-center justify-center gap-1.5 transition disabled:opacity-50"
                      >
                        <DoorClosed className="w-4 h-4" />
                        <span>Đóng bàn</span>
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => handleOpenTable(table)}
                      className="w-full h-11 rounded-xl bg-herb-700 hover:bg-herb-600 text-white font-extrabold text-sm inline-flex items-center justify-center gap-2 shadow-sm transition disabled:opacity-50"
                    >
                      <DoorOpen className="w-4 h-4" />
                      <span>Mở bàn</span>
                    </button>
                  )}
                </div>

                <div className="p-4 flex flex-col items-center">
                  <div className="w-40 h-40 rounded-xl border border-stone-200 bg-white p-2 flex items-center justify-center text-center">
                    {qrErr ? (
                      <div className="text-xs font-semibold text-red-700 px-2">
                        <AlertCircle className="w-5 h-5 mx-auto mb-1 text-red-600" />
                        <span>{qrErr}</span>
                      </div>
                    ) : qrSrc ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={qrSrc} alt={`QR ${tableLabel}`} className="w-full h-full" />
                    ) : (
                      <span className="text-xs text-stone-400">Đang tạo QR...</span>
                    )}
                  </div>
                  <p className="mt-2 text-[11px] font-mono text-stone-500 break-all text-center line-clamp-1">
                    {table.url}
                  </p>
                </div>

                <div className="px-3.5 py-3 bg-stone-50 border-t border-stone-200 grid grid-cols-3 gap-2 mt-auto">
                  <button
                    type="button"
                    disabled={isBusy || Boolean(qrErr)}
                    onClick={() => handleDownloadQrPng(table)}
                    className="h-10 rounded-xl bg-brand-600 hover:bg-brand-700 disabled:bg-stone-300 text-white font-bold text-xs inline-flex items-center justify-center gap-1"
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

      <AdminBillModal
        accessToken={session.accessToken}
        table={billModalTable}
        onClose={() => setBillModalTable(null)}
        onChanged={(msg) => {
          notify(msg);
          loadTables();
        }}
      />

      {/* Force close modal when table still has open orders */}
      {forceCloseModal && (
        <div
          className="print:hidden fixed inset-0 z-50 bg-stone-950/60 flex items-center justify-center p-4"
          onClick={() => setForceCloseModal(null)}
        >
          <form
            onSubmit={handleConfirmForceClose}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md bg-white rounded-3xl p-6 space-y-4 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <h2 className="text-xl font-extrabold text-stone-900">
                Ép đóng Bàn {String(forceCloseModal.table.table_number).padStart(2, '0')}?
              </h2>
              <button
                type="button"
                onClick={() => setForceCloseModal(null)}
                className="w-9 h-9 rounded-full bg-stone-100 flex items-center justify-center"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <p className="text-sm text-stone-600">
              Bàn này vẫn còn đơn chưa thanh toán hoặc chưa hủy. Nếu muốn ép đóng bàn, vui lòng nhập lý do bắt buộc:
            </p>
            <input
              type="text"
              required
              maxLength={200}
              value={forceCloseModal.reason}
              onChange={(e) =>
                setForceCloseModal((prev) => (prev ? { ...prev, reason: e.target.value } : null))
              }
              placeholder="Ví dụ: Khách chuyển sang bàn khác / đã thu tiền mặt"
              className="w-full h-11 px-3.5 rounded-xl border border-stone-300 text-sm"
            />
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setForceCloseModal(null)}
                className="h-11 px-4 rounded-xl bg-stone-100 font-bold text-sm"
              >
                Hủy
              </button>
              <button
                type="submit"
                disabled={!forceCloseModal.reason.trim() || busyId != null}
                className="h-11 px-5 rounded-xl bg-red-600 hover:bg-red-700 text-white font-bold text-sm disabled:opacity-50"
              >
                Xác nhận ép đóng
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Dedicated A4 Print Grid */}
      <section className="hidden print:block space-y-3">
        <div className="text-center border-b border-stone-300 pb-2">
          <p className="text-lg font-extrabold text-stone-950">{SHOP_NAME} — Mã QR gọi món tại bàn</p>
        </div>
        <div className="grid grid-cols-3 gap-4">
          {tables.map((table) => {
            const qrSrc = qrMap[table.id];
            const qrErr = qrErrorMap[table.id];
            const label = `BÀN ${String(table.table_number).padStart(2, '0')}`;
            return (
              <div
                key={`print-${table.id}`}
                style={{ breakInside: 'avoid', pageBreakInside: 'avoid' }}
                className="border-2 border-stone-900 rounded-2xl p-3 flex flex-col items-center text-center bg-white"
              >
                <p className="text-sm font-extrabold tracking-wide text-brand-700">
                  {SHOP_NAME}
                </p>
                <p className="text-2xl font-black text-stone-950 mt-0.5">{label}</p>
                <div className="my-2 w-40 h-40 flex items-center justify-center">
                  {qrErr ? (
                    <span className="text-xs text-red-700 font-bold">{qrErr}</span>
                  ) : qrSrc ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={qrSrc} alt={label} className="w-full h-full" />
                  ) : null}
                </div>
                <p className="text-xs font-bold text-stone-800">Quét QR để gọi món tại bàn</p>
                <p className="text-[9px] font-mono text-stone-500 mt-0.5 truncate max-w-full">
                  {table.url}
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
