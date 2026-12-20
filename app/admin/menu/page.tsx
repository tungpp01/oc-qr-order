'use client';

import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  FolderPlus,
  Image as ImageIcon,
  Pencil,
  Plus,
  SlidersHorizontal,
  Trash2,
  X,
} from 'lucide-react';
import { useAdminAuth } from '@/components/AdminGuard';
import {
  createAdminCategory,
  createAdminItemOption,
  createAdminMenuItem,
  deleteAdminCategory,
  deleteAdminItemOption,
  deleteAdminMenuItem,
  fetchAdminCategories,
  fetchAdminMenuItems,
  updateAdminCategory,
  updateAdminMenuItem,
} from '@/lib/api-client';
import { OPTION_GROUP_LABELS, formatLang, formatVND, getDishImage } from '@/lib/format';
import type { AdminCategory, ItemOption, MenuItem, OptionGroup, SaleUnit } from '@/lib/types';

const PRESET_IMAGES = [
  { label: 'Ốc hương', url: '/images/oc-huong.jpg' },
  { label: 'Ốc xào me', url: '/images/oc-xao-me.jpg' },
  { label: 'Nghêu hấp', url: '/images/ngheu-hap.jpg' },
  { label: 'Nướng mỡ hành', url: '/images/hau-nuong.jpg' },
  { label: 'Mì / Rau xào', url: '/images/mi-xao.jpg' },
  { label: 'Bia / Nước', url: '/images/bia-nuoc.jpg' },
];

export default function AdminMenuPage() {
  const { session } = useAdminAuth();
  const [categories, setCategories] = useState<AdminCategory[]>([]);
  const [items, setItems] = useState<MenuItem[]>([]);
  const [activeCategoryId, setActiveCategoryId] = useState<string>('all');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  // Category modal state
  const [catModalOpen, setCatModalOpen] = useState(false);
  const [editingCat, setEditingCat] = useState<AdminCategory | null>(null);
  const [catName, setCatName] = useState('');
  const [catSortOrder, setCatSortOrder] = useState('1');

  // Menu item modal state
  const [itemModalOpen, setItemModalOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<MenuItem | null>(null);
  const [itemName, setItemName] = useState('');
  const [itemDesc, setItemDesc] = useState('');
  const [itemSaleUnit, setItemSaleUnit] = useState<SaleUnit>('portion');
  const [itemPrice, setItemPrice] = useState('90000');
  const [itemPricePerKg, setItemPricePerKg] = useState('350000');
  const [itemMinWeightG, setItemMinWeightG] = useState('200');
  const [itemStepG, setItemStepG] = useState('100');
  const [itemCategoryId, setItemCategoryId] = useState('');
  const [itemImageUrl, setItemImageUrl] = useState('');
  const [itemAvailable, setItemAvailable] = useState(true);

  // Option manager modal state
  const [optionDish, setOptionDish] = useState<MenuItem | null>(null);
  const [optName, setOptName] = useState('');
  const [optGroup, setOptGroup] = useState<OptionGroup>('spice');
  const [optDelta, setOptDelta] = useState('0');

  const [saving, setSaving] = useState(false);

  const notify = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 3000);
  };

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [cats, menuItems] = await Promise.all([
        fetchAdminCategories(session.accessToken),
        fetchAdminMenuItems(session.accessToken),
      ]);
      setCategories(cats);
      setItems(menuItems);
      setError(null);
      setOptionDish((prev) => (prev ? menuItems.find((m) => m.id === prev.id) ?? null : null));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể tải dữ liệu thực đơn.');
    } finally {
      setLoading(false);
    }
  }, [session.accessToken]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const catMap = useMemo(() => new Map(categories.map((c) => [c.id, c])), [categories]);

  const visibleItems = useMemo(() => {
    if (activeCategoryId === 'all') return items;
    return items.filter((i) => i.category_id === activeCategoryId);
  }, [items, activeCategoryId]);

  // --- Category handlers ---
  const openAddCategory = () => {
    setEditingCat(null);
    setCatName('');
    setCatSortOrder(String(categories.length + 1));
    setCatModalOpen(true);
  };

  const openEditCategory = (cat: AdminCategory) => {
    setEditingCat(cat);
    setCatName(cat.name);
    setCatSortOrder(String(cat.sort_order));
    setCatModalOpen(true);
  };

  const handleSaveCategory = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError(null);
    try {
      const sort_order = Number.parseInt(catSortOrder, 10) || 0;
      if (editingCat) {
        await updateAdminCategory(session.accessToken, editingCat.id, {
          name: catName.trim(),
          sort_order,
        });
        notify('Đã cập nhật nhóm món');
      } else {
        await createAdminCategory(session.accessToken, { name: catName.trim(), sort_order });
        notify('Đã thêm nhóm món mới');
      }
      setCatModalOpen(false);
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể lưu nhóm món.');
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteCategory = async (cat: AdminCategory) => {
    if (!confirm(`Xóa nhóm "${cat.name}"? (Chỉ xóa được khi nhóm không còn món nào)`)) return;
    setError(null);
    try {
      await deleteAdminCategory(session.accessToken, cat.id);
      if (activeCategoryId === cat.id) setActiveCategoryId('all');
      notify(`Đã xóa nhóm "${cat.name}"`);
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể xóa nhóm đang chứa món.');
    }
  };

  // --- Menu Item handlers ---
  const openAddItem = () => {
    setEditingItem(null);
    setItemName('');
    setItemDesc('');
    setItemSaleUnit('portion');
    setItemPrice('85000');
    setItemPricePerKg('350000');
    setItemMinWeightG('200');
    setItemStepG('100');
    setItemCategoryId(
      activeCategoryId !== 'all' ? activeCategoryId : (categories[0]?.id ?? '')
    );
    setItemImageUrl('');
    setItemAvailable(true);
    setItemModalOpen(true);
  };

  const openEditItem = (item: MenuItem) => {
    setEditingItem(item);
    setItemName(item.name);
    setItemDesc(item.description ?? '');
    setItemSaleUnit(item.sale_unit === 'weight' ? 'weight' : 'portion');
    setItemPrice(String(item.price));
    setItemPricePerKg(String(item.price_per_kg ?? item.price * 10));
    setItemMinWeightG(String(item.min_weight_g ?? 200));
    setItemStepG(String(item.step_g ?? 100));
    setItemCategoryId(item.category_id ?? categories[0]?.id ?? '');
    setItemImageUrl(item.image_url ?? '');
    setItemAvailable(item.is_available);
    setItemModalOpen(true);
  };

  const handleSaveItem = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError(null);
    try {
      const isWeight = itemSaleUnit === 'weight';
      const pricePerKg = Math.max(0, Number.parseInt(itemPricePerKg, 10) || 0);
      const minWeightG = Math.max(50, Number.parseInt(itemMinWeightG, 10) || 100);
      const stepG = Math.max(50, Number.parseInt(itemStepG, 10) || 100);
      const price = isWeight
        ? Math.round(pricePerKg / 10)
        : Math.max(0, Number.parseInt(itemPrice, 10) || 0);
      const body = {
        category_id: itemCategoryId,
        name: itemName.trim(),
        description: itemDesc.trim(),
        price,
        sale_unit: itemSaleUnit,
        price_per_kg: isWeight ? pricePerKg : null,
        min_weight_g: isWeight ? minWeightG : 100,
        step_g: isWeight ? stepG : 100,
        image_url: itemImageUrl.trim() || null,
        is_available: itemAvailable,
      };
      if (editingItem) {
        await updateAdminMenuItem(session.accessToken, editingItem.id, body);
        notify(`Đã cập nhật món "${body.name}"`);
      } else {
        await createAdminMenuItem(session.accessToken, body);
        notify(`Đã thêm món "${body.name}"`);
      }
      setItemModalOpen(false);
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể lưu món ăn.');
    } finally {
      setSaving(false);
    }
  };

  const handleToggleAvailable = async (item: MenuItem) => {
    setError(null);
    try {
      await updateAdminMenuItem(session.accessToken, item.id, {
        is_available: !item.is_available,
      });
      notify(
        !item.is_available
          ? `Đã mở bán lại "${item.name}"`
          : `Đã đánh dấu tạm hết "${item.name}"`
      );
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể cập nhật trạng thái món.');
    }
  };

  const handleDeleteItem = async (item: MenuItem) => {
    if (!confirm(`Xóa món "${item.name}" khỏi thực đơn?`)) return;
    setError(null);
    try {
      await deleteAdminMenuItem(session.accessToken, item.id);
      notify(`Đã xóa món "${item.name}"`);
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể xóa món (có thể đã nằm trong order cũ).');
    }
  };

  // --- Item Options handlers ---
  const handleAddOption = async (e: FormEvent) => {
    e.preventDefault();
    if (!optionDish || !optName.trim()) return;
    setSaving(true);
    setError(null);
    try {
      await createAdminItemOption(session.accessToken, {
        menu_item_id: optionDish.id,
        name: optName.trim(),
        option_group: optGroup,
        price_delta: Number.parseInt(optDelta, 10) || 0,
      });
      setOptName('');
      setOptDelta('0');
      notify('Đã thêm tùy chọn');
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể thêm tùy chọn.');
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteOption = async (opt: ItemOption) => {
    setError(null);
    try {
      await deleteAdminItemOption(session.accessToken, opt.id);
      notify(`Đã xóa tùy chọn "${opt.name}"`);
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể xóa tùy chọn.');
    }
  };

  return (
    <main className="max-w-[1400px] mx-auto px-4 sm:px-6 py-6 space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold text-stone-900">Quản lý Thực đơn</h1>
          <p className="text-sm text-stone-500 mt-0.5">
            {categories.length} nhóm • {items.length} món ({items.filter((i) => i.is_available).length} đang bán)
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={openAddCategory}
            className="h-11 px-4 rounded-xl bg-white hover:bg-stone-50 border border-stone-300 text-stone-800 font-bold text-sm inline-flex items-center gap-2 shadow-sm transition"
          >
            <FolderPlus className="w-4 h-4 text-brand-600" />
            <span>Thêm nhóm</span>
          </button>
          <button
            type="button"
            onClick={openAddItem}
            disabled={categories.length === 0}
            className="h-11 px-4 rounded-xl bg-brand-600 hover:bg-brand-700 text-white font-bold text-sm inline-flex items-center gap-2 shadow transition disabled:opacity-50"
          >
            <Plus className="w-4 h-4" />
            <span>Thêm món mới</span>
          </button>
        </div>
      </div>

      {error && (
        <div className="rounded-2xl bg-red-50 border border-red-200 p-4 flex items-center gap-3 text-red-800 font-semibold text-sm">
          <AlertCircle className="w-5 h-5 shrink-0 text-red-600" />
          <span>{error}</span>
        </div>
      )}

      {/* Categories Bar */}
      <section className="bg-white rounded-2xl border border-stone-200 p-4 shadow-sm">
        <h2 className="text-sm font-bold text-stone-500 uppercase tracking-wider mb-3">
          Nhóm món ({categories.length})
        </h2>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => setActiveCategoryId('all')}
            className={`h-10 px-4 rounded-xl text-sm font-bold transition ${
              activeCategoryId === 'all'
                ? 'bg-stone-900 text-white'
                : 'bg-stone-100 text-stone-700 hover:bg-stone-200'
            }`}
          >
            Tất cả ({items.length})
          </button>

          {categories.map((cat) => {
            const count = items.filter((i) => i.category_id === cat.id).length;
            const active = activeCategoryId === cat.id;
            return (
              <div
                key={cat.id}
                className={`inline-flex items-center rounded-xl border transition ${
                  active
                    ? 'bg-brand-600 text-white border-brand-600'
                    : 'bg-stone-50 text-stone-800 border-stone-200'
                }`}
              >
                <button
                  type="button"
                  onClick={() => setActiveCategoryId(cat.id)}
                  className="h-10 pl-3.5 pr-2 text-sm font-bold"
                >
                  {cat.name} ({count})
                </button>
                <button
                  type="button"
                  onClick={() => openEditCategory(cat)}
                  aria-label={`Sửa nhóm ${cat.name}`}
                  className={`p-1.5 rounded-lg ${active ? 'hover:bg-white/20' : 'hover:bg-stone-200'}`}
                >
                  <Pencil className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => handleDeleteCategory(cat)}
                  aria-label={`Xóa nhóm ${cat.name}`}
                  className={`p-1.5 mr-1 rounded-lg ${active ? 'hover:bg-white/20' : 'hover:bg-red-100 text-red-600'}`}
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            );
          })}
        </div>
      </section>

      {/* Menu items grid */}
      {loading ? (
        <div className="bg-white rounded-2xl border border-stone-200 p-10 text-center text-stone-500 font-semibold">
          Đang tải thực đơn...
        </div>
      ) : visibleItems.length === 0 ? (
        <div className="bg-white rounded-2xl border border-stone-200 p-10 text-center text-stone-500 font-semibold">
          Chưa có món nào trong nhóm này.
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {visibleItems.map((item) => {
            const cat = item.category_id ? catMap.get(item.category_id) : undefined;
            return (
              <article
                key={item.id}
                className={`bg-white rounded-2xl border shadow-sm overflow-hidden flex flex-col ${
                  item.is_available ? 'border-stone-200' : 'border-red-200 bg-red-50/30'
                }`}
              >
                <div className="p-4 flex gap-3.5">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={getDishImage(item)}
                    alt={item.name}
                    className={`w-24 h-24 rounded-xl object-cover shrink-0 bg-brand-50 ${
                      item.is_available ? '' : 'grayscale opacity-65'
                    }`}
                  />
                  <div className="flex-1 min-w-0">
                    <div className="flex items-start justify-between gap-2">
                      <span className="text-xs font-bold text-brand-700 bg-brand-50 px-2 py-0.5 rounded-md">
                        {cat?.name ?? 'Chưa phân nhóm'}
                      </span>
                      <button
                        type="button"
                        onClick={() => handleToggleAvailable(item)}
                        className={`px-2.5 py-1 rounded-full text-xs font-extrabold transition ${
                          item.is_available
                            ? 'bg-herb-100 text-herb-700 hover:bg-teal-200'
                            : 'bg-red-100 text-red-700 hover:bg-red-200'
                        }`}
                      >
                        {item.is_available ? 'Còn hàng' : 'Tạm hết'}
                      </button>
                    </div>
                    <h3 className="text-lg font-extrabold text-stone-900 mt-1.5 leading-snug">
                      {item.name}
                    </h3>
                    <p className="text-xs text-stone-500 line-clamp-2 mt-0.5">
                      {item.description || 'Chưa có mô tả'}
                    </p>
                    {item.sale_unit === 'weight' && item.price_per_kg != null ? (
                      <div className="mt-2">
                        <p className="text-base font-extrabold text-brand-700">
                          {formatVND(item.price_per_kg)}/kg
                          <span className="ml-1.5 text-xs font-bold text-teal-700">
                            ({formatVND(Math.round(item.price_per_kg / 10))}/lạng)
                          </span>
                        </p>
                        <p className="text-[11px] font-semibold text-stone-500">
                          Bán theo cân • Tối thiểu {formatLang(item.min_weight_g ?? 100)} • Bước {formatLang(item.step_g ?? 100)}
                        </p>
                      </div>
                    ) : (
                      <p className="text-lg font-extrabold text-brand-700 mt-2">
                        {formatVND(item.price)}
                      </p>
                    )}
                  </div>
                </div>

                <div className="px-4 py-3 bg-stone-50 border-t border-stone-200 flex items-center justify-between gap-2 mt-auto">
                  <button
                    type="button"
                    onClick={() => setOptionDish(item)}
                    className="h-9 px-3 rounded-lg bg-white hover:bg-brand-50 border border-stone-300 text-stone-800 text-xs font-bold inline-flex items-center gap-1.5 transition"
                  >
                    <SlidersHorizontal className="w-3.5 h-3.5 text-brand-600" />
                    <span>Tùy chọn ({item.item_options?.length ?? 0})</span>
                  </button>

                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => openEditItem(item)}
                      className="h-9 px-3 rounded-lg bg-white hover:bg-stone-100 border border-stone-300 text-stone-800 text-xs font-bold inline-flex items-center gap-1"
                    >
                      <Pencil className="w-3.5 h-3.5" />
                      <span>Sửa</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDeleteItem(item)}
                      className="h-9 px-3 rounded-lg bg-white hover:bg-red-50 border border-red-200 text-red-700 text-xs font-bold inline-flex items-center gap-1"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>Xóa</span>
                    </button>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Modal: Add/Edit Category */}
      {catModalOpen && (
        <div
          className="fixed inset-0 z-50 bg-stone-950/60 flex items-center justify-center p-4"
          onClick={() => setCatModalOpen(false)}
        >
          <form
            onSubmit={handleSaveCategory}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md bg-white rounded-3xl p-6 space-y-4 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <h2 className="text-xl font-extrabold">
                {editingCat ? 'Sửa nhóm món' : 'Thêm nhóm món mới'}
              </h2>
              <button
                type="button"
                onClick={() => setCatModalOpen(false)}
                className="w-9 h-9 rounded-full bg-stone-100 flex items-center justify-center"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div>
              <label className="block text-sm font-bold mb-1">Tên nhóm</label>
              <input
                type="text"
                required
                value={catName}
                onChange={(e) => setCatName(e.target.value)}
                placeholder="Ví dụ: Ốc nướng mỡ hành"
                className="w-full h-11 px-3.5 rounded-xl border border-stone-300 text-base"
              />
            </div>

            <div>
              <label className="block text-sm font-bold mb-1">Thứ tự hiển thị</label>
              <input
                type="number"
                value={catSortOrder}
                onChange={(e) => setCatSortOrder(e.target.value)}
                className="w-full h-11 px-3.5 rounded-xl border border-stone-300 text-base"
              />
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setCatModalOpen(false)}
                className="h-11 px-4 rounded-xl bg-stone-100 font-bold text-sm"
              >
                Hủy
              </button>
              <button
                type="submit"
                disabled={saving}
                className="h-11 px-5 rounded-xl bg-brand-600 text-white font-bold text-sm"
              >
                {saving ? 'Đang lưu...' : 'Lưu nhóm'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Modal: Add/Edit Menu Item */}
      {itemModalOpen && (
        <div
          className="fixed inset-0 z-50 bg-stone-950/60 flex items-center justify-center p-4"
          onClick={() => setItemModalOpen(false)}
        >
          <form
            onSubmit={handleSaveItem}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-lg max-h-[90vh] overflow-y-auto bg-white rounded-3xl p-6 space-y-4 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <h2 className="text-xl font-extrabold">
                {editingItem ? 'Sửa món ăn' : 'Thêm món mới'}
              </h2>
              <button
                type="button"
                onClick={() => setItemModalOpen(false)}
                className="w-9 h-9 rounded-full bg-stone-100 flex items-center justify-center"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div className="sm:col-span-2">
                <label className="block text-sm font-bold mb-1">Tên món</label>
                <input
                  type="text"
                  required
                  value={itemName}
                  onChange={(e) => setItemName(e.target.value)}
                  placeholder="Ví dụ: Ốc hương sốt trứng muối"
                  className="w-full h-11 px-3.5 rounded-xl border border-stone-300 text-base"
                />
              </div>

              <div>
                <label className="block text-sm font-bold mb-1">Nhóm món</label>
                <select
                  required
                  value={itemCategoryId}
                  onChange={(e) => setItemCategoryId(e.target.value)}
                  className="w-full h-11 px-3 rounded-xl border border-stone-300 text-base bg-white"
                >
                  {categories.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-sm font-bold mb-1">Loại bán</label>
                <select
                  value={itemSaleUnit}
                  onChange={(e) => setItemSaleUnit(e.target.value as SaleUnit)}
                  className="w-full h-11 px-3 rounded-xl border border-stone-300 text-base bg-white"
                >
                  <option value="portion">Theo phần</option>
                  <option value="weight">Theo cân (kg / lạng)</option>
                </select>
              </div>

              {itemSaleUnit === 'weight' ? (
                <>
                  <div className="sm:col-span-2">
                    <label className="block text-sm font-bold mb-1">
                      Giá mỗi kg (VNĐ/kg) — tương đương{' '}
                      {formatVND(Math.round((Number.parseInt(itemPricePerKg, 10) || 0) / 10))}/lạng
                    </label>
                    <input
                      type="number"
                      min={0}
                      step={1000}
                      required
                      value={itemPricePerKg}
                      onChange={(e) => setItemPricePerKg(e.target.value)}
                      className="w-full h-11 px-3.5 rounded-xl border border-stone-300 text-base"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-bold mb-1">
                      Tối thiểu (gam) — {formatLang(Number.parseInt(itemMinWeightG, 10) || 100)}
                    </label>
                    <input
                      type="number"
                      min={50}
                      step={50}
                      required
                      value={itemMinWeightG}
                      onChange={(e) => setItemMinWeightG(e.target.value)}
                      className="w-full h-11 px-3.5 rounded-xl border border-stone-300 text-base"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-bold mb-1">
                      Bước nhảy (gam) — {formatLang(Number.parseInt(itemStepG, 10) || 100)}
                    </label>
                    <input
                      type="number"
                      min={50}
                      step={50}
                      required
                      value={itemStepG}
                      onChange={(e) => setItemStepG(e.target.value)}
                      className="w-full h-11 px-3.5 rounded-xl border border-stone-300 text-base"
                    />
                  </div>
                </>
              ) : (
                <div className="sm:col-span-2">
                  <label className="block text-sm font-bold mb-1">Giá bán (VNĐ / phần)</label>
                  <input
                    type="number"
                    min={0}
                    step={1000}
                    required
                    value={itemPrice}
                    onChange={(e) => setItemPrice(e.target.value)}
                    className="w-full h-11 px-3.5 rounded-xl border border-stone-300 text-base"
                  />
                </div>
              )}

              <div className="sm:col-span-2">
                <label className="block text-sm font-bold mb-1">Mô tả ngắn</label>
                <textarea
                  rows={2}
                  value={itemDesc}
                  onChange={(e) => setItemDesc(e.target.value)}
                  placeholder="Mô tả hương vị, khẩu phần..."
                  className="w-full px-3.5 py-2 rounded-xl border border-stone-300 text-base"
                />
              </div>

              <div className="sm:col-span-2">
                <label className="block text-sm font-bold mb-1 flex items-center gap-1.5">
                  <ImageIcon className="w-4 h-4 text-brand-600" />
                  <span>Đường dẫn ảnh (URL)</span>
                </label>
                <input
                  type="text"
                  value={itemImageUrl}
                  onChange={(e) => setItemImageUrl(e.target.value)}
                  placeholder="https://... hoặc /images/oc-huong.jpg"
                  className="w-full h-11 px-3.5 rounded-xl border border-stone-300 text-sm"
                />
                <div className="flex flex-wrap gap-1.5 mt-2">
                  {PRESET_IMAGES.map((img) => (
                    <button
                      key={img.url}
                      type="button"
                      onClick={() => setItemImageUrl(img.url)}
                      className="px-2.5 py-1 rounded-lg bg-stone-100 hover:bg-brand-100 text-xs font-semibold text-stone-700"
                    >
                      {img.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="sm:col-span-2 flex items-center gap-2.5 pt-1">
                <input
                  id="item-available"
                  type="checkbox"
                  checked={itemAvailable}
                  onChange={(e) => setItemAvailable(e.target.checked)}
                  className="w-5 h-5 accent-brand-600"
                />
                <label htmlFor="item-available" className="text-sm font-bold text-stone-800">
                  Đang còn hàng (hiển thị cho khách đặt)
                </label>
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setItemModalOpen(false)}
                className="h-11 px-4 rounded-xl bg-stone-100 font-bold text-sm"
              >
                Hủy
              </button>
              <button
                type="submit"
                disabled={saving}
                className="h-11 px-5 rounded-xl bg-brand-600 text-white font-bold text-sm"
              >
                {saving ? 'Đang lưu...' : 'Lưu món ăn'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Modal: Item Options */}
      {optionDish && (
        <div
          className="fixed inset-0 z-50 bg-stone-950/60 flex items-center justify-center p-4"
          onClick={() => setOptionDish(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-lg bg-white rounded-3xl p-6 space-y-4 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-xl font-extrabold">Tùy chọn món</h2>
                <p className="text-sm text-stone-500">{optionDish.name}</p>
              </div>
              <button
                type="button"
                onClick={() => setOptionDish(null)}
                className="w-9 h-9 rounded-full bg-stone-100 flex items-center justify-center"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-2 max-h-56 overflow-y-auto">
              {(optionDish.item_options ?? []).length === 0 ? (
                <p className="text-sm text-stone-500 text-center py-4 bg-stone-50 rounded-xl">
                  Món này chưa có tùy chọn riêng.
                </p>
              ) : (
                optionDish.item_options.map((opt) => (
                  <div
                    key={opt.id}
                    className="flex items-center justify-between gap-2 px-3.5 py-2.5 rounded-xl border border-stone-200 bg-stone-50"
                  >
                    <div>
                      <p className="text-sm font-bold text-stone-900">{opt.name}</p>
                      <p className="text-xs text-stone-500">
                        {OPTION_GROUP_LABELS[opt.option_group]} •{' '}
                        {opt.price_delta > 0 ? `+${formatVND(opt.price_delta)}` : 'Miễn phí'}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleDeleteOption(opt)}
                      className="p-2 rounded-lg text-red-600 hover:bg-red-50"
                      aria-label={`Xóa ${opt.name}`}
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                ))
              )}
            </div>

            <form onSubmit={handleAddOption} className="pt-3 border-t border-stone-200 space-y-3">
              <p className="text-sm font-bold text-stone-800">Thêm tùy chọn mới</p>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                <input
                  type="text"
                  required
                  value={optName}
                  onChange={(e) => setOptName(e.target.value)}
                  placeholder="Tên (vd: Sốt trứng muối)"
                  className="h-10 px-3 rounded-xl border border-stone-300 text-sm sm:col-span-3"
                />
                <select
                  value={optGroup}
                  onChange={(e) => setOptGroup(e.target.value as OptionGroup)}
                  className="h-10 px-2.5 rounded-xl border border-stone-300 text-sm bg-white sm:col-span-2"
                >
                  <option value="spice">Độ cay (spice)</option>
                  <option value="sauce">Loại sốt (sauce)</option>
                  <option value="preparation">Cách chế biến (preparation)</option>
                </select>
                <input
                  type="number"
                  min={0}
                  step={1000}
                  value={optDelta}
                  onChange={(e) => setOptDelta(e.target.value)}
                  placeholder="Phụ thu"
                  className="h-10 px-3 rounded-xl border border-stone-300 text-sm"
                />
              </div>
              <button
                type="submit"
                disabled={saving}
                className="w-full h-11 rounded-xl bg-brand-600 hover:bg-brand-700 text-white font-bold text-sm"
              >
                {saving ? 'Đang thêm...' : '+ Thêm tùy chọn'}
              </button>
            </form>
          </div>
        </div>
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
