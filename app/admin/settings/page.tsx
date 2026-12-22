'use client';

import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { AlertCircle, Building2, CheckCircle2, Percent, Save } from 'lucide-react';
import { useAdminAuth } from '@/components/AdminGuard';
import { fetchAdminSettings, updateAdminSettingsFull } from '@/lib/api-client';
import { VIETQR_BANKS } from '@/lib/vietqr';

export default function AdminSettingsPage() {
  const { session } = useAdminAuth();
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  const [bankBin, setBankBin] = useState('');
  const [bankAccountNumber, setBankAccountNumber] = useState('');
  const [bankAccountName, setBankAccountName] = useState('');
  const [transferPrefix, setTransferPrefix] = useState('SANGOC');
  const [serviceFeePercent, setServiceFeePercent] = useState('0');
  const [autoOpenEnabled, setAutoOpenEnabled] = useState(true);
  const [pendingMaxItems, setPendingMaxItems] = useState('20');
  const [sessionIdleHours, setSessionIdleHours] = useState('4');

  const notify = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 3500);
  };

  const loadSettings = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await fetchAdminSettings(session.accessToken);
      setBankBin(data.bank_bin ?? '');
      setBankAccountNumber(data.bank_account_number ?? '');
      setBankAccountName(data.bank_account_name ?? '');
      setTransferPrefix(data.transfer_prefix || 'SANGOC');
      setServiceFeePercent(String(data.service_fee_percent ?? 0));
      setAutoOpenEnabled(data.auto_open_enabled !== false);
      setPendingMaxItems(String(data.pending_max_items ?? 20));
      setSessionIdleHours(String(data.session_idle_hours ?? 4));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể tải cấu hình quán.');
    } finally {
      setLoading(false);
    }
  }, [session.accessToken]);

  useEffect(() => {
    loadSettings();
  }, [loadSettings]);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError(null);
    try {
      const fee = Math.max(0, Math.min(100, Number.parseInt(serviceFeePercent, 10) || 0));
      const maxPending = Math.max(1, Math.min(500, Number.parseInt(pendingMaxItems, 10) || 20));
      const idleHrs = Math.max(1, Math.min(72, Number.parseInt(sessionIdleHours, 10) || 4));
      const selectedBank = VIETQR_BANKS.find((b) => b.bin === bankBin);
      const saved = await updateAdminSettingsFull(session.accessToken, {
        bank_bin: bankBin,
        bank_name: selectedBank?.shortName ?? '',
        bank_account_number: bankAccountNumber.trim(),
        bank_account_name: bankAccountName.trim(),
        transfer_prefix: transferPrefix.trim() || 'SANGOC',
        service_fee_percent: fee,
        auto_open_enabled: autoOpenEnabled,
        pending_max_items: maxPending,
        session_idle_hours: idleHrs,
      });
      setTransferPrefix(saved.transfer_prefix || 'SANGOC');
      setBankAccountName(saved.bank_account_name ?? '');
      setServiceFeePercent(String(saved.service_fee_percent ?? 0));
      setAutoOpenEnabled(saved.auto_open_enabled !== false);
      setPendingMaxItems(String(saved.pending_max_items ?? 20));
      setSessionIdleHours(String(saved.session_idle_hours ?? 4));
      notify('Đã lưu cấu hình quán thành công!');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể lưu cấu hình.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <main className="max-w-3xl mx-auto px-4 sm:px-6 py-6 space-y-6">
      <div>
        <h1 className="text-2xl font-extrabold text-stone-900">Cài đặt thanh toán & VietQR</h1>
        <p className="text-sm text-stone-500 mt-0.5">
          Thông tin tài khoản ngân hàng chỉ lưu trên máy chủ để sinh mã VietQR chuẩn NAPAS 247 khi chốt bill.
        </p>
      </div>

      {error && (
        <div className="rounded-2xl bg-red-50 border border-red-200 p-4 flex items-start gap-2.5 text-red-800 text-sm">
          <AlertCircle className="w-5 h-5 shrink-0 text-red-600 mt-0.5" />
          <p className="font-semibold">{error}</p>
        </div>
      )}

      {loading ? (
        <div className="bg-white rounded-2xl border border-stone-200 p-10 text-center text-stone-500 font-semibold">
          Đang tải cấu hình...
        </div>
      ) : (
        <form
          onSubmit={handleSubmit}
          className="bg-white rounded-3xl border border-stone-200 p-6 shadow-sm space-y-6"
        >
          <div className="space-y-4">
            <h2 className="text-lg font-extrabold text-stone-900 flex items-center gap-2">
              <Building2 className="w-5 h-5 text-brand-600" />
              <span>Tài khoản ngân hàng nhận tiền (VietQR)</span>
            </h2>

            <div>
              <label htmlFor="bank-bin" className="block text-sm font-bold text-stone-700 mb-1">
                Ngân hàng
              </label>
              <select
                id="bank-bin"
                value={bankBin}
                onChange={(e) => setBankBin(e.target.value)}
                className="w-full h-11 px-3.5 rounded-xl border border-stone-300 bg-white text-base font-medium"
              >
                <option value="">-- Chưa chọn ngân hàng --</option>
                {VIETQR_BANKS.map((bank) => (
                  <option key={bank.bin} value={bank.bin}>
                    {bank.shortName} ({bank.bin}) — {bank.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label htmlFor="bank-acc-num" className="block text-sm font-bold text-stone-700 mb-1">
                  Số tài khoản
                </label>
                <input
                  id="bank-acc-num"
                  type="text"
                  value={bankAccountNumber}
                  onChange={(e) => setBankAccountNumber(e.target.value)}
                  placeholder="Ví dụ: 0123456789"
                  className="w-full h-11 px-3.5 rounded-xl border border-stone-300 text-base font-mono"
                />
              </div>

              <div>
                <label htmlFor="bank-acc-name" className="block text-sm font-bold text-stone-700 mb-1">
                  Tên chủ tài khoản (không dấu)
                </label>
                <input
                  id="bank-acc-name"
                  type="text"
                  value={bankAccountName}
                  onChange={(e) => setBankAccountName(e.target.value)}
                  placeholder="Ví dụ: NGUYEN VAN SANG"
                  className="w-full h-11 px-3.5 rounded-xl border border-stone-300 text-base uppercase"
                />
              </div>
            </div>

            <div>
              <label htmlFor="transfer-prefix" className="block text-sm font-bold text-stone-700 mb-1">
                Tiền tố nội dung chuyển khoản (mặc định SANGOC)
              </label>
              <input
                id="transfer-prefix"
                type="text"
                maxLength={12}
                value={transferPrefix}
                onChange={(e) => setTransferPrefix(e.target.value)}
                placeholder="SANGOC"
                className="w-full sm:w-64 h-11 px-3.5 rounded-xl border border-stone-300 text-base font-mono uppercase"
              />
              <p className="text-xs text-stone-500 mt-1">
                Nội dung tự động có dạng: <code className="bg-stone-100 px-1.5 py-0.5 rounded font-mono">{(transferPrefix || 'SANGOC').toUpperCase()} B01 0042</code> (tối đa 25 ký tự, không dấu).
              </p>
            </div>
          </div>

          <hr className="border-stone-200" />

          <div className="space-y-3">
            <h2 className="text-lg font-extrabold text-stone-900 flex items-center gap-2">
              <Percent className="w-5 h-5 text-brand-600" />
              <span>Phí dịch vụ mặc định</span>
            </h2>
            <div>
              <label htmlFor="service-fee" className="block text-sm font-bold text-stone-700 mb-1">
                Phí dịch vụ (%) — nhập 0 nếu không thu
              </label>
              <input
                id="service-fee"
                type="number"
                min={0}
                max={100}
                step={1}
                value={serviceFeePercent}
                onChange={(e) => setServiceFeePercent(e.target.value)}
                className="w-32 h-11 px-3.5 rounded-xl border border-stone-300 text-base font-extrabold"
              />
            </div>
          </div>

          <hr className="border-stone-200" />

          <div className="space-y-4">
            <h2 className="text-lg font-extrabold text-stone-900">
              Phiên bàn tự động (Auto-open)
            </h2>

            <label className="flex items-start gap-3 p-3.5 rounded-2xl border border-stone-200 bg-stone-50 cursor-pointer">
              <input
                type="checkbox"
                checked={autoOpenEnabled}
                onChange={(e) => setAutoOpenEnabled(e.target.checked)}
                className="w-5 h-5 mt-0.5 accent-brand-600"
              />
              <div>
                <p className="text-sm font-extrabold text-stone-900">
                  Tự mở bàn khi khách gửi order
                </p>
                <p className="text-xs text-stone-500 mt-0.5">
                  Khi bật: khách quét QR vào thẳng menu và gửi đơn đầu tiên (bàn sang trạng thái chờ xác nhận). Khi tắt: nhân viên phải mở bàn thủ công tại /admin/tables.
                </p>
              </div>
            </label>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label htmlFor="session-idle-hours" className="block text-sm font-bold text-stone-700 mb-1">
                  Số giờ hết hạn phiên không hoạt động
                </label>
                <input
                  id="session-idle-hours"
                  type="number"
                  min={1}
                  max={72}
                  step={1}
                  value={sessionIdleHours}
                  onChange={(e) => setSessionIdleHours(e.target.value)}
                  className="w-full h-11 px-3.5 rounded-xl border border-stone-300 text-base font-extrabold"
                />
              </div>
              <div>
                <label htmlFor="pending-max-items" className="block text-sm font-bold text-stone-700 mb-1">
                  Giới hạn số món khi chờ xác nhận
                </label>
                <input
                  id="pending-max-items"
                  type="number"
                  min={1}
                  max={500}
                  step={1}
                  value={pendingMaxItems}
                  onChange={(e) => setPendingMaxItems(e.target.value)}
                  className="w-full h-11 px-3.5 rounded-xl border border-stone-300 text-base font-extrabold"
                />
              </div>
            </div>
          </div>

          <div className="pt-2 flex justify-end">
            <button
              type="submit"
              disabled={saving}
              className="h-12 px-6 rounded-xl bg-brand-600 hover:bg-brand-700 text-white font-extrabold text-base inline-flex items-center gap-2 shadow disabled:opacity-50 transition"
            >
              <Save className="w-5 h-5" />
              <span>{saving ? 'Đang lưu...' : 'Lưu cài đặt'}</span>
            </button>
          </div>
        </form>
      )}

      {toast && (
        <div className="fixed bottom-6 right-6 z-50 bg-stone-900 text-white px-4 py-3 rounded-2xl shadow-xl text-sm font-bold flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 text-amber-300" />
          <span>{toast}</span>
        </div>
      )}
    </main>
  );
}
