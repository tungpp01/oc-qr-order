'use client';

import { Plus, Scale, SlidersHorizontal } from 'lucide-react';
import { formatVND, getDishImage } from '@/lib/format';
import type { MenuItem } from '@/lib/types';

interface MenuCardProps {
  item: MenuItem;
  inCartQty: number;
  onSelect: (item: MenuItem) => void;
}

export function MenuCard({ item, inCartQty, onSelect }: MenuCardProps) {
  const imageSrc = getDishImage(item);
  const hasOptions = item.item_options && item.item_options.length > 0;
  const isWeight = item.sale_unit === 'weight' && item.price_per_kg != null;
  const pricePerKg = item.price_per_kg ?? 0;
  const pricePerLang = Math.round(pricePerKg / 10);

  return (
    <article
      onClick={() => item.is_available && onSelect(item)}
      className={`group relative bg-white rounded-2xl border border-shell-border p-3 sm:p-3.5 shadow-soft transition flex gap-3 sm:gap-3.5 items-stretch overflow-hidden ${
        item.is_available
          ? 'cursor-pointer active:scale-[0.99] hover:border-brand-300'
          : 'opacity-65 cursor-not-allowed'
      }`}
    >
      <div className="relative w-24 h-24 sm:w-28 sm:h-28 rounded-xl overflow-hidden bg-brand-50 shrink-0">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={imageSrc}
          alt={item.name}
          loading="lazy"
          className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
        />
        {!item.is_available && (
          <div className="absolute inset-0 bg-stone-900/60 flex items-center justify-center">
            <span className="text-white text-xs font-bold uppercase tracking-wider px-2.5 py-1 rounded-full bg-stone-900/80">
              Tạm hết
            </span>
          </div>
        )}
        {inCartQty > 0 && (
          <span className="absolute top-2 left-2 min-w-7 h-7 px-2 rounded-full bg-brand-600 text-white text-sm font-extrabold flex items-center justify-center shadow">
            {inCartQty}
          </span>
        )}
      </div>

      <div className="flex-1 min-w-0 flex flex-col justify-between py-0.5">
        <div>
          <h3 className="text-lg font-bold text-shell-ink leading-snug line-clamp-2">
            {item.name}
          </h3>
          {item.description && (
            <p className="mt-1 text-sm text-shell-muted leading-snug line-clamp-2">
              {item.description}
            </p>
          )}
          <div className="mt-1.5 flex flex-wrap gap-1.5">
            {isWeight && (
              <span className="inline-flex items-center gap-1 text-xs font-semibold text-teal-800 bg-teal-50 border border-teal-200 px-2 py-0.5 rounded-full">
                <Scale className="w-3 h-3" />
                <span>Bán theo cân</span>
              </span>
            )}
            {hasOptions && (
              <span className="inline-flex items-center gap-1 text-xs font-semibold text-amber-800 bg-amber-50 border border-amber-200 px-2 py-0.5 rounded-full">
                <SlidersHorizontal className="w-3 h-3" />
                <span>Có tùy chọn vị</span>
              </span>
            )}
          </div>
        </div>

        <div className="mt-2.5 flex items-end justify-between gap-2">
          <div className="min-w-0">
            {isWeight ? (
              <>
                <p className="text-base sm:text-lg font-extrabold text-brand-700 tracking-tight leading-tight">
                  {formatVND(pricePerKg)}
                  <span className="text-xs font-bold text-shell-muted">/kg</span>
                </p>
                <p className="text-xs font-bold text-teal-700 mt-0.5">
                  {formatVND(pricePerLang)}/lạng
                </p>
              </>
            ) : (
              <span className="text-base sm:text-lg font-extrabold text-brand-700 tracking-tight truncate">
                {formatVND(item.price)}
              </span>
            )}
          </div>

          <button
            type="button"
            disabled={!item.is_available}
            onClick={(e) => {
              e.stopPropagation();
              if (item.is_available) onSelect(item);
            }}
            aria-label={`Thêm ${item.name}`}
            className="inline-flex items-center gap-1 h-10 px-3 sm:px-4 rounded-xl bg-brand-600 hover:bg-brand-700 active:bg-brand-800 disabled:bg-stone-300 text-white font-bold text-sm shadow-sm transition shrink-0"
          >
            <Plus className="w-4 h-4 stroke-[2.75]" />
            <span>Thêm</span>
          </button>
        </div>
      </div>
    </article>
  );
}
