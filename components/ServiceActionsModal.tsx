'use client';

import { useState } from 'react';
import { AlertCircle, BellRing, CreditCard, Banknote, CheckCircle2, X, Send } from 'lucide-react';
import { formatVND } from '@/lib/format';
import type { TableRequestType } from '@/lib/types';

interface ServiceActionsModalProps {
  mode: TableRequestType | null;
  tableNumber: number;
  serverTotal: number | null;
  onClose: () => void;
  onSend: (payload: { type: TableRequestType; note: string; label: string }) => Promise<string | null>;
}

const STAFF_REASONS = [
  'Gọi nhân viên hỗ trợ tại bàn',
  'Xin thêm đá lạnh',
  'Xin thêm chén / đũa / khăn',
  'Xin thêm muối ớt xanh / nước chấm',
];

const MAX_NOTE_LENGTH = 100;

export function ServiceActionsModal({
  mode,
  tableNumber,
  serverTotal,
  onClose,
  onSend,
}: ServiceActionsModalProps) {
  const [selectedReason, setSelectedReason] = useState(STAFF_REASONS[0]);
  const [paymentMethod, setPaymentMethod] = useState<'Tiền mặt' | 'Chuyển khoản'>('Chuyển khoản');
  const [noteInput, setNoteInput] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!mode) return null;

  const isStaff = mode === 'call_staff';

  const handleConfirm = async () => {
    setSending(true);
    setError(null);
    try {
      const customTrimmed = noteInput.trim();
      const rawNote = isStaff
        ? customTrimmed
          ? `${selectedReason} - ${customTrimmed}`
          : selectedReason
        : customTrimmed
          ? `${paymentMethod} - ${customTrimmed}`
          : `Thanh toán ${paymentMethod}`;
      const finalNote = rawNote.slice(0, MAX_NOTE_LENGTH);

      const errMsg = await onSend({
        type: mode,
        note: finalNote,
        label: finalNote,
      });
      if (errMsg) {
        setError(errMsg);
        return;
      }
      setNoteInput('');
      onClose();
    } finally {
      setSending(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-stone-950/60 backdrop-blur-[2px]"
      onClick={() => !sending && onClose()}
      role="dialog"
      aria-modal="true"
    >
      <div
        className="w-full max-w-lg bg-white rounded-t-3xl sm:rounded-3xl overflow-hidden shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-5 py-4 border-b border-shell-border flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div
              className={`w-10 h-10 rounded-xl flex items-center justify-center ${
                isStaff ? 'bg-amber-100 text-amber-800' : 'bg-herb-100 text-herb-700'
              }`}
            >
              {isStaff ? <BellRing className="w-5 h-5" /> : <CreditCard className="w-5 h-5" />}
            </div>
            <div>
              <h2 className="text-xl font-extrabold text-shell-ink">
                {isStaff ? 'Gọi nhân viên' : 'Yêu cầu thanh toán'}
              </h2>
              <p className="text-sm text-shell-muted">
                Bàn {String(tableNumber).padStart(2, '0')}
              </p>
            </div>
          </div>
          <button
            type="button"
            disabled={sending}
            onClick={onClose}
            aria-label="Đóng"
            className="w-10 h-10 rounded-full bg-shell-bg flex items-center justify-center text-shell-ink hover:bg-stone-200"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="px-5 py-4 space-y-4">
          {error && (
            <div className="rounded-xl bg-red-50 border border-red-200 p-3.5 flex items-start gap-2.5 text-red-800 text-sm">
              <AlertCircle className="w-5 h-5 shrink-0 mt-0.5 text-red-600" />
              <p className="font-medium">{error}</p>
            </div>
          )}

          {isStaff ? (
            <div className="space-y-2.5">
              <p className="text-sm font-bold text-shell-ink">Chọn nhu cầu hỗ trợ:</p>
              {STAFF_REASONS.map((reason) => {
                const active = selectedReason === reason;
                return (
                  <button
                    key={reason}
                    type="button"
                    onClick={() => setSelectedReason(reason)}
                    className={`w-full min-h-[48px] px-4 py-3 rounded-xl border-2 text-left text-base flex items-center justify-between transition ${
                      active
                        ? 'border-brand-600 bg-brand-50 text-brand-900 font-bold'
                        : 'border-shell-border bg-white text-shell-ink font-medium hover:border-brand-300'
                    }`}
                  >
                    <span>{reason}</span>
                    {active && <CheckCircle2 className="w-5 h-5 text-brand-600 shrink-0" />}
                  </button>
                );
              })}
            </div>
          ) : (
            <div className="space-y-4">
              <div className="rounded-2xl bg-shell-bg border border-shell-border p-4 flex items-center justify-between">
                <span className="text-base font-semibold text-shell-muted">Tổng hóa đơn hiện tại</span>
                <span className="text-2xl font-extrabold text-brand-700">
                  {serverTotal != null ? formatVND(serverTotal) : 'Tính tại quầy'}
                </span>
              </div>

              <div>
                <p className="text-sm font-bold text-shell-ink mb-2.5">Hình thức dự kiến</p>
                <div className="grid grid-cols-2 gap-3">
                  <button
                    type="button"
                    onClick={() => setPaymentMethod('Chuyển khoản')}
                    className={`p-3.5 rounded-xl border-2 flex flex-col items-center gap-1.5 transition ${
                      paymentMethod === 'Chuyển khoản'
                        ? 'border-herb-600 bg-herb-50 text-herb-700 font-bold'
                        : 'border-shell-border bg-white text-shell-ink font-medium'
                    }`}
                  >
                    <CreditCard className="w-6 h-6" />
                    <span className="text-base">Chuyển khoản</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setPaymentMethod('Tiền mặt')}
                    className={`p-3.5 rounded-xl border-2 flex flex-col items-center gap-1.5 transition ${
                      paymentMethod === 'Tiền mặt'
                        ? 'border-herb-600 bg-herb-50 text-herb-700 font-bold'
                        : 'border-shell-border bg-white text-shell-ink font-medium'
                    }`}
                  >
                    <Banknote className="w-6 h-6" />
                    <span className="text-base">Tiền mặt</span>
                  </button>
                </div>
              </div>
            </div>
          )}

          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label htmlFor="service-request-note" className="text-sm font-bold text-shell-ink">
                Ghi chú thêm <span className="font-normal text-shell-muted">(tùy chọn)</span>
              </label>
              <span className="text-xs font-semibold text-shell-muted">
                {noteInput.length}/{MAX_NOTE_LENGTH}
              </span>
            </div>
            <input
              id="service-request-note"
              type="text"
              maxLength={MAX_NOTE_LENGTH}
              value={noteInput}
              onChange={(e) => setNoteInput(e.target.value.slice(0, MAX_NOTE_LENGTH))}
              placeholder={isStaff ? 'Ví dụ: Cho xin 2 chén và 1 xô đá' : 'Ví dụ: Xuất hóa đơn giúp bàn'}
              className="w-full h-12 rounded-xl border border-shell-border bg-shell-bg px-3.5 text-base text-shell-ink placeholder:text-stone-400 focus:outline-none focus:ring-2 focus:ring-brand-500"
            />
          </div>
        </div>

        <div className="px-5 pt-2 pb-safe">
          <button
            type="button"
            disabled={sending}
            onClick={handleConfirm}
            className={`w-full h-14 rounded-2xl text-white font-extrabold text-base shadow-md transition flex items-center justify-center gap-2 ${
              isStaff
                ? 'bg-brand-600 hover:bg-brand-700 active:bg-brand-800'
                : 'bg-herb-700 hover:bg-herb-600 active:bg-teal-800'
            }`}
          >
            <Send className="w-5 h-5" />
            <span>
              {sending
                ? 'Đang gửi yêu cầu...'
                : isStaff
                  ? 'Gửi yêu cầu gọi nhân viên'
                  : 'Gửi yêu cầu thanh toán'}
            </span>
          </button>
        </div>
      </div>
    </div>
  );
}
