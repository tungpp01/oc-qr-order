'use client';

import { useEffect, useMemo, useState } from 'react';
import { Flame, Minus, Plus, Scale, X, Check } from 'lucide-react';
import {
  DEFAULT_SPICE_OPTIONS,
  OPTION_GROUP_LABELS,
  calcWeightLineTotal,
  formatLang,
  formatVND,
  getDishImage,
} from '@/lib/format';
import type { MenuItem, OptionGroup, SelectedOption } from '@/lib/types';

interface ItemOptionsModalProps {
  item: MenuItem | null;
  onClose: () => void;
  onConfirm: (payload: {
    menuItem: MenuItem;
    quantity: number;
    weightG?: number;
    selectedOptionIds: string[];
    selectedOptions: SelectedOption[];
    note: string;
    unitPrice: number;
    optionsPrice: number;
  }) => void;
}

const QUICK_NOTES = ['Ít mỡ hành', 'Nhiều tỏi phi', 'Không rau răm', 'Để sốt riêng'];

export function ItemOptionsModal({ item, onClose, onConfirm }: ItemOptionsModalProps) {
  const [quantity, setQuantity] = useState(1);
  const [weightG, setWeightG] = useState(200);
  const [note, setNote] = useState('');
  const [selectedByGroup, setSelectedByGroup] = useState<Partial<Record<OptionGroup, SelectedOption>>>({});

  const groupedOptions = useMemo(() => {
    if (!item) return [] as { group: OptionGroup; label: string; options: SelectedOption[]; isFallback: boolean }[];

    const map = new Map<OptionGroup, SelectedOption[]>();
    for (const opt of item.item_options ?? []) {
      const list = map.get(opt.option_group) ?? [];
      list.push({
        id: opt.id,
        name: opt.name,
        option_group: opt.option_group,
        price_delta: opt.price_delta,
      });
      map.set(opt.option_group, list);
    }

    const hasDbSpice = map.has('spice');
    if (!hasDbSpice) {
      map.set('spice', DEFAULT_SPICE_OPTIONS);
    }

    const order: OptionGroup[] = ['preparation', 'sauce', 'spice'];
    return order
      .filter((g) => map.has(g) && (map.get(g)?.length ?? 0) > 0)
      .map((group) => ({
        group,
        label: OPTION_GROUP_LABELS[group],
        options: map.get(group)!,
        isFallback: group === 'spice' && !hasDbSpice,
      }));
  }, [item]);

  useEffect(() => {
    if (!item) return;
    setQuantity(1);
    setWeightG(Math.max(item.min_weight_g ?? 100, item.step_g ?? 100));
    setNote('');
    const initial: Partial<Record<OptionGroup, SelectedOption>> = {};
    for (const g of groupedOptions) {
      if (g.group === 'spice') {
        const defaultSpice =
          g.options.find((o) => o.name.toLowerCase().includes('vừa')) ??
          g.options.find((o) => o.name.toLowerCase().includes('không')) ??
          g.options[0];
        initial.spice = defaultSpice;
      } else {
        initial[g.group] = g.options[0];
      }
    }
    setSelectedByGroup(initial);
  }, [item, groupedOptions]);

  if (!item) return null;

  const selectedOptions = Object.values(selectedByGroup).filter(Boolean) as SelectedOption[];
  const selectedOptionIds = selectedOptions
    .map((o) => o.id)
    .filter((id): id is string => typeof id === 'string' && id.length > 0);

  const fallbackSpice = selectedByGroup.spice && !selectedByGroup.spice.id ? selectedByGroup.spice.name : null;

  const isWeight = item.sale_unit === 'weight' && item.price_per_kg != null;
  const pricePerKg = item.price_per_kg ?? 0;
  const minWeightG = item.min_weight_g ?? 100;
  const stepG = item.step_g ?? 100;

  const extraPrice = selectedOptions.reduce((sum, opt) => sum + (opt.price_delta || 0), 0);
  const unitPrice = isWeight
    ? calcWeightLineTotal(pricePerKg, weightG, extraPrice)
    : item.price + extraPrice;
  const lineTotal = isWeight ? unitPrice : unitPrice * quantity;

  const handleToggleQuickNote = (chip: string) => {
    setNote((prev) => {
      const parts = prev
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);
      if (parts.includes(chip)) {
        return parts.filter((p) => p !== chip).join(', ');
      }
      return [...parts, chip].join(', ');
    });
  };

  const handleSubmit = () => {
    const trimmedNote = note.trim();
    const finalNote = fallbackSpice
      ? trimmedNote
        ? `Độ cay: ${fallbackSpice} • ${trimmedNote}`
        : `Độ cay: ${fallbackSpice}`
      : trimmedNote;

    onConfirm({
      menuItem: item,
      quantity: isWeight ? 1 : quantity,
      weightG: isWeight ? weightG : undefined,
      selectedOptionIds,
      selectedOptions,
      note: finalNote,
      unitPrice,
      optionsPrice: extraPrice,
    });
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-stone-950/60 backdrop-blur-[2px]"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby="item-modal-title"
    >
      <div
        className="w-full max-w-lg max-h-[92vh] bg-white rounded-t-3xl sm:rounded-3xl flex flex-col overflow-hidden shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="relative h-44 sm:h-48 bg-brand-50 shrink-0">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={getDishImage(item)}
            alt={item.name}
            className="w-full h-full object-cover"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-stone-950/75 via-stone-950/20 to-transparent" />
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng"
            className="absolute top-3 right-3 w-10 h-10 rounded-full bg-white/95 text-shell-ink flex items-center justify-center shadow-md hover:bg-white"
          >
            <X className="w-5 h-5" />
          </button>
          <div className="absolute bottom-3 left-4 right-4 text-white">
            <h2 id="item-modal-title" className="text-2xl font-extrabold leading-tight">
              {item.name}
            </h2>
            {isWeight ? (
              <p className="text-brand-200 font-bold text-base mt-0.5">
                {formatVND(pricePerKg)}/kg • {formatVND(Math.round(pricePerKg / 10))}/lạng
              </p>
            ) : (
              <p className="text-brand-200 font-bold text-lg mt-0.5">{formatVND(item.price)}</p>
            )}
          </div>
        </div>

        <div className="flex-1 overflow-y-auto px-5 py-4 space-y-5">
          {item.description && (
            <p className="text-base text-shell-muted leading-relaxed">{item.description}</p>
          )}

          {groupedOptions.map(({ group, label, options }) => (
            <div key={group}>
              <div className="flex items-center justify-between mb-2.5">
                <h3 className="text-base font-bold text-shell-ink flex items-center gap-1.5">
                  {group === 'spice' && <Flame className="w-4 h-4 text-brand-600" />}
                  <span>{label}</span>
                </h3>
                <span className="text-xs font-semibold text-shell-muted bg-stone-100 px-2 py-0.5 rounded-full">
                  Chọn 1
                </span>
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                {options.map((opt) => {
                  const isSelected = selectedByGroup[group]?.name === opt.name;
                  return (
                    <button
                      key={opt.id ?? `${group}-${opt.name}`}
                      type="button"
                      onClick={() =>
                        setSelectedByGroup((prev) => ({ ...prev, [group]: opt }))
                      }
                      className={`min-h-[48px] px-3.5 py-2.5 rounded-xl border-2 text-left transition flex items-center justify-between gap-2 ${
                        isSelected
                          ? 'border-brand-600 bg-brand-50 text-brand-900 font-bold'
                          : 'border-shell-border bg-white text-shell-ink hover:border-brand-300 font-medium'
                      }`}
                    >
                      <span className="text-sm sm:text-base leading-snug">{opt.name}</span>
                      <span className="flex items-center gap-1 shrink-0">
                        {(opt.price_delta ?? 0) > 0 && (
                          <span className="text-xs font-bold text-brand-700">
                            +{formatVND(opt.price_delta ?? 0)}
                          </span>
                        )}
                        {isSelected && <Check className="w-4 h-4 text-brand-600" />}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          ))}

          <div>
            <label htmlFor="dish-note" className="block text-base font-bold text-shell-ink mb-2">
              Ghi chú cho bếp <span className="text-sm font-normal text-shell-muted">(tùy chọn)</span>
            </label>
            <div className="flex flex-wrap gap-2 mb-2.5">
              {QUICK_NOTES.map((chip) => {
                const active = note.includes(chip);
                return (
                  <button
                    key={chip}
                    type="button"
                    onClick={() => handleToggleQuickNote(chip)}
                    className={`px-3 py-1.5 rounded-full text-xs font-semibold border transition ${
                      active
                        ? 'bg-brand-600 text-white border-brand-600'
                        : 'bg-shell-bg text-shell-muted border-shell-border hover:border-brand-300'
                    }`}
                  >
                    {chip}
                  </button>
                );
              })}
            </div>
            <textarea
              id="dish-note"
              rows={2}
              value={note}
              onChange={(e) => setNote(e.target.value)}
              maxLength={160}
              placeholder="Ví dụ: ít cay giúp bé, không hành phi..."
              className="w-full rounded-xl border border-shell-border bg-shell-bg px-3.5 py-2.5 text-base text-shell-ink placeholder:text-stone-400 focus:outline-none focus:ring-2 focus:ring-brand-500 focus:border-brand-500"
            />
          </div>
        </div>

        <div className="border-t border-shell-border bg-white px-5 pt-3.5 pb-safe space-y-2 shrink-0">
          {isWeight && (
            <div className="flex items-center justify-between text-xs font-semibold text-teal-800 bg-teal-50 border border-teal-200 rounded-xl px-3 py-2">
              <span className="inline-flex items-center gap-1.5">
                <Scale className="w-3.5 h-3.5 shrink-0" />
                <span>Giá chính xác sau khi cân (tối thiểu {formatLang(minWeightG)}, bước {formatLang(stepG)})</span>
              </span>
            </div>
          )}

          <div className="flex items-center gap-3">
            {isWeight ? (
              <div className="flex items-center bg-shell-bg border border-shell-border rounded-xl p-1">
                <button
                  type="button"
                  disabled={weightG <= minWeightG}
                  onClick={() => setWeightG((w) => Math.max(minWeightG, w - stepG))}
                  aria-label="Giảm khối lượng"
                  className="w-10 h-10 rounded-lg flex items-center justify-center text-shell-ink hover:bg-white disabled:opacity-40 active:scale-95 transition"
                >
                  <Minus className="w-5 h-5" />
                </button>
                <div className="min-w-[82px] px-1.5 text-center leading-tight">
                  <p className="text-sm font-extrabold text-shell-ink">{formatLang(weightG)}</p>
                  <p className="text-[11px] font-semibold text-shell-muted">{weightG}g</p>
                </div>
                <button
                  type="button"
                  onClick={() => setWeightG((w) => Math.min(10000, w + stepG))}
                  aria-label="Tăng khối lượng"
                  className="w-10 h-10 rounded-lg flex items-center justify-center text-shell-ink hover:bg-white active:scale-95 transition"
                >
                  <Plus className="w-5 h-5" />
                </button>
              </div>
            ) : (
              <div className="flex items-center bg-shell-bg border border-shell-border rounded-xl p-1">
                <button
                  type="button"
                  onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                  aria-label="Giảm số lượng"
                  className="w-10 h-10 rounded-lg flex items-center justify-center text-shell-ink hover:bg-white active:scale-95 transition"
                >
                  <Minus className="w-5 h-5" />
                </button>
                <span className="w-10 text-center text-lg font-extrabold text-shell-ink">
                  {quantity}
                </span>
                <button
                  type="button"
                  onClick={() => setQuantity((q) => Math.min(99, q + 1))}
                  aria-label="Tăng số lượng"
                  className="w-10 h-10 rounded-lg flex items-center justify-center text-shell-ink hover:bg-white active:scale-95 transition"
                >
                  <Plus className="w-5 h-5" />
                </button>
              </div>
            )}

            <button
              type="button"
              onClick={handleSubmit}
              className="flex-1 h-12 px-3 sm:px-4 rounded-xl bg-brand-600 hover:bg-brand-700 active:bg-brand-800 text-white font-bold text-sm sm:text-base shadow-md transition flex items-center justify-center gap-1.5"
            >
              <span>Thêm</span>
              <span>•</span>
              <span>Tạm tính {formatVND(lineTotal)}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
