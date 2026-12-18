'use client';

import { ShoppingBag, ChevronRight } from 'lucide-react';
import { formatVND } from '@/lib/format';

interface CartBarProps {
  totalCount: number;
  totalPrice: number;
  onOpen: () => void;
}

export function CartBar({ totalCount, totalPrice, onOpen }: CartBarProps) {
  if (totalCount <= 0) return null;

  return (
    <div className="fixed bottom-0 inset-x-0 z-30 px-4 pt-2 pb-safe bg-gradient-to-t from-shell-bg via-shell-bg/95 to-transparent pointer-events-none">
      <div className="max-w-lg mx-auto pointer-events-auto">
        <button
          type="button"
          onClick={onOpen}
          className="w-full h-16 px-4 rounded-2xl bg-brand-600 hover:bg-brand-700 active:scale-[0.99] text-white shadow-bar transition flex items-center justify-between gap-3"
        >
          <div className="flex items-center gap-3 min-w-0">
            <div className="relative w-11 h-11 rounded-xl bg-white/15 flex items-center justify-center shrink-0">
              <ShoppingBag className="w-5 h-5" />
              <span className="absolute -top-1.5 -right-1.5 min-w-6 h-6 px-1.5 rounded-full bg-amber-300 text-brand-900 text-xs font-extrabold flex items-center justify-center shadow">
                {totalCount}
              </span>
            </div>
            <div className="text-left">
              <p className="text-xs font-medium text-brand-100">Giỏ hàng của bàn</p>
              <p className="text-xl font-extrabold tracking-tight leading-tight">
                {formatVND(totalPrice)}
              </p>
            </div>
          </div>

          <div className="inline-flex items-center gap-1 bg-white text-brand-700 font-extrabold text-sm px-3.5 py-2.5 rounded-xl shrink-0">
            <span>Đặt món</span>
            <ChevronRight className="w-4 h-4 stroke-[2.5]" />
          </div>
        </button>
      </div>
    </div>
  );
}
