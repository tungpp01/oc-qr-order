'use client';

import { Suspense, useState, type FormEvent } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { AlertCircle, Flame, Loader2, Lock, Mail, ShieldCheck } from 'lucide-react';
import { signInAdmin } from '@/lib/admin-auth';
import { isMockEnabled } from '@/lib/api-client';

function AdminLoginForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const nextPath = searchParams.get('next') || '/admin/kitchen';
  const mockMode = isMockEnabled();

  const [email, setEmail] = useState(mockMode ? 'admin@ocdem.vn' : '');
  const [password, setPassword] = useState(mockMode ? 'admin1234' : '');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const result = await signInAdmin(email, password);
      if (result.error || !result.session) {
        setError(result.error || 'Đăng nhập thất bại.');
        return;
      }
      router.replace(nextPath.startsWith('/admin') ? nextPath : '/admin/kitchen');
    } finally {
      setLoading(false);
    }
  };

  return (
    <main className="min-h-screen bg-stone-950 flex items-center justify-center p-4">
      <div className="w-full max-w-md bg-white rounded-3xl shadow-2xl overflow-hidden">
        <div className="bg-gradient-to-br from-brand-700 via-brand-600 to-amber-600 px-6 py-7 text-white">
          <div className="inline-flex items-center gap-2 bg-white/15 px-3 py-1 rounded-full text-xs font-bold mb-3">
            <Flame className="w-4 h-4 text-amber-200" />
            <span>Ốc Đêm Sài Gòn • Quản trị</span>
          </div>
          <h1 className="text-2xl font-extrabold tracking-tight">Đăng nhập Admin</h1>
          <p className="text-sm text-brand-100 mt-1">
            Sử dụng tài khoản Supabase Auth có <code className="bg-black/20 px-1.5 py-0.5 rounded whitespace-nowrap">app_metadata.role = &quot;admin&quot;</code>.
          </p>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          {mockMode && (
            <div className="rounded-xl bg-amber-50 border border-amber-200 px-3.5 py-2.5 text-xs text-amber-900">
              <p className="font-bold">Chế độ Dev Mock đang bật (NEXT_PUBLIC_USE_MOCK=true)</p>
              <p className="mt-0.5">
                Nhấn &ldquo;Đăng nhập&rdquo; với tài khoản điền sẵn để kiểm thử giao diện bếp & quản trị local.
              </p>
            </div>
          )}

          {error && (
            <div className="rounded-xl bg-red-50 border border-red-200 p-3.5 flex items-start gap-2.5 text-red-800 text-sm">
              <AlertCircle className="w-5 h-5 shrink-0 mt-0.5 text-red-600" />
              <p className="font-medium">{error}</p>
            </div>
          )}

          <div>
            <label htmlFor="admin-email" className="block text-sm font-bold text-shell-ink mb-1.5">
              Email quản trị
            </label>
            <div className="relative">
              <Mail className="w-4 h-4 text-stone-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                id="admin-email"
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="admin@quanoctuoisong.vn"
                className="w-full h-12 pl-10 pr-3.5 rounded-xl border border-shell-border bg-shell-bg text-base text-shell-ink focus:outline-none focus:ring-2 focus:ring-brand-500"
              />
            </div>
          </div>

          <div>
            <label htmlFor="admin-password" className="block text-sm font-bold text-shell-ink mb-1.5">
              Mật khẩu
            </label>
            <div className="relative">
              <Lock className="w-4 h-4 text-stone-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                id="admin-password"
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                className="w-full h-12 pl-10 pr-3.5 rounded-xl border border-shell-border bg-shell-bg text-base text-shell-ink focus:outline-none focus:ring-2 focus:ring-brand-500"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={loading}
            className="w-full h-13 py-3.5 rounded-xl bg-brand-600 hover:bg-brand-700 active:bg-brand-800 disabled:bg-brand-400 text-white font-extrabold text-base shadow-md transition flex items-center justify-center gap-2"
          >
            {loading ? (
              <>
                <Loader2 className="w-5 h-5 animate-spin" />
                <span>Đang xác thực...</span>
              </>
            ) : (
              <>
                <ShieldCheck className="w-5 h-5" />
                <span>Đăng nhập quản trị</span>
              </>
            )}
          </button>

          <div className="pt-2 text-center">
            <Link href="/" className="text-sm font-semibold text-shell-muted hover:text-brand-700">
              ← Quay về trang danh sách bàn
            </Link>
          </div>
        </form>
      </div>
    </main>
  );
}

export default function AdminLoginPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-stone-950 flex items-center justify-center text-white font-bold">
          Đang tải...
        </div>
      }
    >
      <AdminLoginForm />
    </Suspense>
  );
}
