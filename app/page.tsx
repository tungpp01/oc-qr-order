import Link from 'next/link';
import { QrCode, UtensilsCrossed, ArrowRight, Flame } from 'lucide-react';
import { SEED_TABLES } from '@/lib/demo-store';
import { SHOP_NAME, SHOP_SUBTITLE } from '@/lib/shop-config';

export default function HomePage() {
  return (
    <main className="min-h-screen bg-shell-bg pb-12">
      <header className="bg-gradient-to-br from-brand-700 via-brand-600 to-amber-600 text-white px-5 pt-10 pb-8 shadow-md">
        <div className="max-w-lg mx-auto">
          <div className="inline-flex items-center gap-2 bg-white/15 backdrop-blur-sm px-3.5 py-1.5 rounded-full text-sm font-semibold mb-4">
            <Flame className="w-4 h-4 text-amber-200" />
            <span>{SHOP_SUBTITLE}</span>
          </div>
          <h1 className="text-3xl font-extrabold tracking-tight leading-tight">
            {SHOP_NAME}
          </h1>
          <p className="mt-2 text-brand-50 text-base leading-relaxed">
            Quét mã QR tại bàn để xem thực đơn, chọn vị cay/sốt và theo dõi món lên bàn trực tiếp.
          </p>
        </div>
      </header>

      <section className="max-w-lg mx-auto px-4 -mt-4">
        <div className="bg-white rounded-2xl border border-shell-border shadow-soft p-5 mb-6">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-start gap-3">
              <div className="w-11 h-11 rounded-xl bg-brand-100 text-brand-700 flex items-center justify-center shrink-0">
                <QrCode className="w-6 h-6" />
              </div>
              <div>
                <h2 className="text-lg font-bold text-shell-ink">Chọn bàn để trải nghiệm</h2>
                <p className="text-sm text-shell-muted mt-0.5">
                  Mỗi bàn có một đường dẫn QR riêng dạng <code className="bg-brand-50 text-brand-800 px-1.5 py-0.5 rounded font-mono text-xs">/b/[token]</code>.
                </p>
              </div>
            </div>
            <Link
              href="/admin/login"
              className="shrink-0 px-3.5 py-2 rounded-xl bg-stone-900 hover:bg-stone-800 text-white text-xs font-bold transition"
            >
              Quản trị / Bếp
            </Link>
          </div>
        </div>

        <div className="flex items-center justify-between mb-3 px-1">
          <h3 className="text-base font-bold text-shell-ink flex items-center gap-2">
            <UtensilsCrossed className="w-4 h-4 text-brand-600" />
            <span>Danh sách 15 bàn</span>
          </h3>
          <span className="text-xs font-medium text-shell-muted">Nhấn để mở menu bàn</span>
        </div>

        <div className="grid grid-cols-3 sm:grid-cols-5 gap-3">
          {SEED_TABLES.map((table) => (
            <Link
              key={table.id}
              href={`/b/${table.token}`}
              className="group bg-white hover:bg-brand-50 active:scale-[0.98] transition rounded-2xl border border-shell-border hover:border-brand-300 p-4 flex flex-col items-center justify-center text-center shadow-sm"
            >
              <span className="text-xs font-semibold text-shell-muted uppercase tracking-wide">
                Bàn
              </span>
              <span className="text-2xl font-extrabold text-brand-700 mt-0.5">
                {String(table.table_number).padStart(2, '0')}
              </span>
              <span className="mt-2 inline-flex items-center gap-1 text-xs font-semibold text-brand-600 group-hover:translate-x-0.5 transition-transform">
                Mở <ArrowRight className="w-3 h-3" />
              </span>
            </Link>
          ))}
        </div>
      </section>
    </main>
  );
}
