'use client';

import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { BarChart3, ChefHat, Flame, LayoutDashboard, LogOut, QrCode, Settings, ShieldAlert, UtensilsCrossed } from 'lucide-react';
import { getAdminSession, signOutAdmin, type AdminAuthSession } from '@/lib/admin-auth';
import { SHOP_NAME } from '@/lib/shop-config';

interface AdminContextValue {
  session: AdminAuthSession;
  logout: () => Promise<void>;
}

const AdminContext = createContext<AdminContextValue | null>(null);

export function useAdminAuth(): AdminContextValue {
  const ctx = useContext(AdminContext);
  if (!ctx) {
    throw new Error('useAdminAuth must be used inside AdminGuard');
  }
  return ctx;
}

const NAV_ITEMS = [
  { href: '/admin', label: 'Tổng quan', icon: LayoutDashboard, exact: true },
  { href: '/admin/kitchen', label: 'Bếp', icon: ChefHat, exact: false },
  { href: '/admin/menu', label: 'Thực đơn', icon: UtensilsCrossed, exact: false },
  { href: '/admin/tables', label: 'Bàn & QR', icon: QrCode, exact: false },
  { href: '/admin/reports', label: 'Báo cáo', icon: BarChart3, exact: false },
  { href: '/admin/settings', label: 'Cài đặt', icon: Settings, exact: false },
];

export function AdminGuard({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const isLoginPage = pathname === '/admin/login';

  const [session, setSession] = useState<AdminAuthSession | null>(null);
  const [checking, setChecking] = useState(!isLoginPage);

  useEffect(() => {
    if (isLoginPage) {
      setChecking(false);
      return;
    }

    let cancelled = false;
    async function verify() {
      setChecking(true);
      const s = await getAdminSession();
      if (cancelled) return;
      if (!s) {
        setSession(null);
        setChecking(false);
        router.replace(`/admin/login?next=${encodeURIComponent(pathname || '/admin/kitchen')}`);
        return;
      }
      setSession(s);
      setChecking(false);
    }

    verify();
    return () => {
      cancelled = true;
    };
  }, [isLoginPage, pathname, router]);

  const handleLogout = async () => {
    await signOutAdmin();
    setSession(null);
    router.replace('/admin/login');
  };

  if (isLoginPage) {
    return <>{children}</>;
  }

  if (checking || !session) {
    return (
      <div className="min-h-screen bg-stone-950 text-white flex flex-col items-center justify-center p-6 text-center">
        <div className="w-16 h-16 rounded-2xl bg-brand-600/20 border border-brand-500/40 text-brand-400 flex items-center justify-center mb-4">
          <ShieldAlert className="w-8 h-8 animate-pulse" />
        </div>
        <p className="text-xl font-bold">Đang kiểm tra quyền quản trị...</p>
        <p className="text-sm text-stone-400 mt-1">Chỉ tài khoản role admin mới được truy cập.</p>
      </div>
    );
  }

  return (
    <AdminContext.Provider value={{ session, logout: handleLogout }}>
      <div className="min-h-screen bg-stone-100 text-stone-900">
        <header className="print:hidden sticky top-0 z-30 bg-stone-950 text-white border-b border-stone-800 shadow-md">
          <div className="max-w-[1600px] mx-auto px-3 sm:px-5 h-16 flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 lg:gap-5 min-w-0">
              <Link href="/admin" className="flex items-center gap-2 shrink-0">
                <div className="w-9 h-9 rounded-xl bg-brand-600 flex items-center justify-center shadow">
                  <Flame className="w-5 h-5 text-amber-200" />
                </div>
                <div className="hidden xl:block">
                  <p className="text-base font-extrabold leading-tight">{SHOP_NAME}</p>
                  <p className="text-[11px] font-semibold text-stone-400 uppercase tracking-wider">
                    Quản trị tổng & Bếp
                  </p>
                </div>
              </Link>

              <nav className="flex items-center gap-1 overflow-x-auto no-scrollbar">
                {NAV_ITEMS.map(({ href, label, icon: Icon, exact }) => {
                  const active = exact
                    ? pathname === href
                    : pathname === href || pathname?.startsWith(`${href}/`);
                  return (
                    <Link
                      key={href}
                      href={href}
                      className={`h-10 px-3 lg:px-3.5 rounded-xl font-bold text-sm inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition ${
                        active
                          ? 'bg-brand-600 text-white shadow'
                          : 'text-stone-300 hover:bg-stone-800 hover:text-white'
                      }`}
                    >
                      <Icon className="w-4 h-4 shrink-0" />
                      <span>{label}</span>
                    </Link>
                  );
                })}
              </nav>
            </div>

            <div className="flex items-center gap-2.5 shrink-0">
              {session.isMock && (
                <span className="hidden md:inline-flex items-center px-2.5 py-1 rounded-full bg-amber-500/20 border border-amber-400/40 text-amber-300 text-xs font-bold">
                  DEV MOCK
                </span>
              )}
              <span className="hidden 2xl:inline text-sm text-stone-400 font-medium truncate max-w-[180px]">
                {session.email}
              </span>
              <button
                type="button"
                onClick={handleLogout}
                className="h-10 px-3 rounded-xl bg-stone-800 hover:bg-stone-700 text-stone-200 font-bold text-sm inline-flex items-center gap-1.5 transition"
              >
                <LogOut className="w-4 h-4" />
                <span className="hidden md:inline">Đăng xuất</span>
              </button>
            </div>
          </div>
        </header>

        <div className="print:p-0">{children}</div>
      </div>
    </AdminContext.Provider>
  );
}
