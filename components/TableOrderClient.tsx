'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import {
  AlertTriangle,
  BellRing,
  CheckCircle2,
  ClipboardList,
  Flame,
  Lock,
  PauseCircle,
  Receipt,
  Search,
  UtensilsCrossed,
  X,
} from 'lucide-react';
import { BillPanel } from '@/components/BillPanel';
import { CartBar } from '@/components/CartBar';
import { CartSheet } from '@/components/CartSheet';
import { ItemOptionsModal } from '@/components/ItemOptionsModal';
import { MenuCard } from '@/components/MenuCard';
import { OrderStatusPanel } from '@/components/OrderStatusPanel';
import { ServiceActionsModal } from '@/components/ServiceActionsModal';
import {
  ApiClientError,
  cancelGuestOrder,
  createGuestOrder,
  createTableRequest,
  fetchGuestBill,
  fetchGuestOrders,
  fetchMenu,
  fetchTableInfo,
  isMockEnabled,
} from '@/lib/api-client';
import { calcWeightLineTotal, formatLang, formatTime } from '@/lib/format';
import { SHOP_NAME } from '@/lib/shop-config';
import { createTableBrowserClient } from '@/lib/supabase/client';
import type {
  CartItem,
  CategoryWithItems,
  MenuItem,
  OrderRecord,
  SelectedOption,
  ServiceRequestItem,
  TableBillRecord,
  TableInfo,
  TableRequestType,
} from '@/lib/types';

interface TableOrderClientProps {
  token: string;
  initialTab?: 'menu' | 'orders' | 'bill';
}

export function TableOrderClient({ token, initialTab = 'menu' }: TableOrderClientProps) {
  const [table, setTable] = useState<TableInfo | null>(null);
  const [tableError, setTableError] = useState<string | null>(null);
  const [menuError, setMenuError] = useState<string | null>(null);
  const [loadingInit, setLoadingInit] = useState(true);

  const [categories, setCategories] = useState<CategoryWithItems[]>([]);
  const [activeCategoryId, setActiveCategoryId] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState('');

  const [activeTab, setActiveTab] = useState<'menu' | 'orders' | 'bill'>(initialTab);
  const [selectedDish, setSelectedDish] = useState<MenuItem | null>(null);

  const [cart, setCart] = useState<CartItem[]>([]);
  const [cartOpen, setCartOpen] = useState(false);
  const [submittingOrder, setSubmittingOrder] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);

  const [orders, setOrders] = useState<OrderRecord[]>([]);
  const [bill, setBill] = useState<TableBillRecord | null>(null);
  const [loadingOrders, setLoadingOrders] = useState(false);
  const [loadingBill, setLoadingBill] = useState(false);
  const [cancellingOrderId, setCancellingOrderId] = useState<string | null>(null);
  const [realtimeConnected, setRealtimeConnected] = useState(false);
  const [lastUpdatedAt, setLastUpdatedAt] = useState<string | null>(null);

  const [serviceModal, setServiceModal] = useState<TableRequestType | null>(null);
  const [recentServiceRequests, setRecentServiceRequests] = useState<ServiceRequestItem[]>([]);
  const [toast, setToast] = useState<string | null>(null);

  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const idempotencyKeyRef = useRef<string | null>(null);
  const cartStorageKey = `oc_cart_${token}`;
  const mockMode = isMockEnabled();

  const showToast = useCallback((message: string) => {
    setToast(message);
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    toastTimerRef.current = setTimeout(() => setToast(null), 3500);
  }, []);

  useEffect(() => {
    try {
      const raw = sessionStorage.getItem(cartStorageKey);
      if (raw) {
        const parsed = JSON.parse(raw) as CartItem[];
        if (Array.isArray(parsed)) setCart(parsed);
      }
    } catch {
      // ignore storage errors
    }
  }, [cartStorageKey]);

  useEffect(() => {
    // Reset Idempotency-Key whenever cart contents change
    idempotencyKeyRef.current = null;
    try {
      sessionStorage.setItem(cartStorageKey, JSON.stringify(cart));
    } catch {
      // ignore storage errors
    }
  }, [cart, cartStorageKey]);

  const refreshTableStatus = useCallback(async () => {
    try {
      const info = await fetchTableInfo(token);
      setTable(info);
    } catch (err) {
      if (err instanceof ApiClientError && (err.status === 401 || err.status === 404)) {
        setTableError(err.message);
      }
    }
  }, [token]);

  const fetchOrders = useCallback(
    async (silent = false) => {
      if (!silent) setLoadingOrders(true);
      try {
        const data = await fetchGuestOrders(token);
        setOrders(data);
        setLastUpdatedAt(new Date().toISOString());
      } catch (err) {
        if (err instanceof ApiClientError && err.status === 401) {
          setTableError(err.message);
        }
      } finally {
        if (!silent) setLoadingOrders(false);
      }
    },
    [token]
  );

  const fetchBillData = useCallback(
    async (silent = false) => {
      if (!silent) setLoadingBill(true);
      try {
        const data = await fetchGuestBill(token);
        setBill(data);
      } catch (err) {
        if (err instanceof ApiClientError && err.status === 401) {
          setTableError(err.message);
        }
      } finally {
        if (!silent) setLoadingBill(false);
      }
    },
    [token]
  );

  const refreshMenu = useCallback(async () => {
    try {
      const menuData = await fetchMenu();
      setCategories(menuData);
      setMenuError(null);
    } catch (err) {
      setMenuError(err instanceof Error ? err.message : 'Không thể tải thực đơn.');
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    async function init() {
      setLoadingInit(true);
      setTableError(null);
      setMenuError(null);

      try {
        const tableData = await fetchTableInfo(token);
        if (cancelled) return;
        setTable(tableData);
      } catch (err) {
        if (!cancelled) {
          setTableError(
            err instanceof Error ? err.message : 'Mã QR bàn không hợp lệ hoặc không thể kết nối.'
          );
          setLoadingInit(false);
        }
        return;
      }

      try {
        const [menuData, orderData, billData] = await Promise.all([
          fetchMenu(),
          fetchGuestOrders(token),
          fetchGuestBill(token).catch(() => null),
        ]);
        if (cancelled) return;
        setCategories(menuData);
        setOrders(orderData);
        setBill(billData);
        setLastUpdatedAt(new Date().toISOString());
      } catch (err) {
        if (!cancelled) {
          if (err instanceof ApiClientError && err.status === 401) {
            setTableError(err.message);
          } else {
            setMenuError(err instanceof Error ? err.message : 'Không thể tải dữ liệu thực đơn.');
          }
        }
      } finally {
        if (!cancelled) setLoadingInit(false);
      }
    }

    init();
    return () => {
      cancelled = true;
    };
  }, [token]);

  // Realtime subscription + visibility-aware polling fallback
  useEffect(() => {
    if (!table) return;

    const supabase = !mockMode ? createTableBrowserClient(token) : null;
    let channel: ReturnType<NonNullable<typeof supabase>['channel']> | null = null;

    if (supabase) {
      channel = supabase
        .channel(`guest-live-${table.table_number}`)
        .on('postgres_changes', { event: '*', schema: 'public', table: 'orders' }, () => {
          fetchOrders(true);
          fetchBillData(true);
        })
        .on('postgres_changes', { event: '*', schema: 'public', table: 'table_sessions' }, () => {
          refreshTableStatus();
          fetchOrders(true);
          fetchBillData(true);
        })
        .on('postgres_changes', { event: '*', schema: 'public', table: 'settings' }, () => {
          refreshTableStatus();
        })
        .subscribe((status) => {
          setRealtimeConnected(status === 'SUBSCRIBED');
        });
    }

    const interval = setInterval(() => {
      if (document.visibilityState === 'visible') {
        refreshTableStatus();
        fetchOrders(true);
        if (activeTab === 'bill') fetchBillData(true);
      }
    }, 5000);

    return () => {
      clearInterval(interval);
      setRealtimeConnected(false);
      if (supabase && channel) {
        supabase.removeChannel(channel);
      }
    };
  }, [table, token, mockMode, activeTab, fetchOrders, fetchBillData, refreshTableStatus]);

  const menuMap = useMemo(() => {
    const map = new Map<string, MenuItem>();
    for (const cat of categories) {
      for (const item of cat.menu_items ?? []) {
        map.set(item.id, item);
      }
    }
    return map;
  }, [categories]);

  const cartQtyByDish = useMemo(() => {
    const map = new Map<string, number>();
    for (const item of cart) {
      map.set(item.menuItem.id, (map.get(item.menuItem.id) ?? 0) + item.quantity);
    }
    return map;
  }, [cart]);

  const cartTotalCount = useMemo(() => cart.reduce((s, i) => s + i.quantity, 0), [cart]);
  const cartTotalPrice = useMemo(
    () => cart.reduce((s, i) => s + (i.weightG != null ? i.unitPrice : i.unitPrice * i.quantity), 0),
    [cart]
  );

  const serverTableTotal = useMemo<number | null>(() => {
    if (bill) return bill.grand_total;
    const unpaid = orders.filter((o) => o.status !== 'cancelled' && o.status !== 'paid');
    let hasSnapshot = false;
    let total = 0;
    for (const order of unpaid) {
      if (order.total_amount != null) {
        hasSnapshot = true;
        total += order.total_amount;
      }
    }
    return hasSnapshot ? total : null;
  }, [orders, bill]);

  const filteredCategories = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return categories
      .filter((cat) => activeCategoryId === 'all' || cat.id === activeCategoryId)
      .map((cat) => ({
        ...cat,
        menu_items: (cat.menu_items ?? []).filter((item) => {
          if (!q) return true;
          return (
            item.name.toLowerCase().includes(q) ||
            (item.description ?? '').toLowerCase().includes(q)
          );
        }),
      }))
      .filter((cat) => cat.menu_items.length > 0);
  }, [categories, activeCategoryId, searchQuery]);

  const isTableOpen = table?.is_open !== false;
  const isOrderingEnabled = table?.ordering_enabled !== false;
  const canPlaceOrder = isTableOpen && isOrderingEnabled;

  const handleSelectDish = (item: MenuItem) => {
    if (!isTableOpen) {
      showToast('Bàn chưa được mở. Vui lòng bấm "Gọi NV" để mở bàn!');
      return;
    }
    if (!isOrderingEnabled) {
      showToast('Quán đang tạm ngừng nhận order mới.');
      return;
    }
    setSelectedDish(item);
  };

  const handleAddToCart = (payload: {
    menuItem: MenuItem;
    quantity: number;
    weightG?: number;
    selectedOptionIds: string[];
    selectedOptions: SelectedOption[];
    note: string;
    unitPrice: number;
    optionsPrice: number;
  }) => {
    const optSignature = [...payload.selectedOptionIds].sort().join('|');
    const isWeight = payload.weightG != null;
    const cartKey = `${payload.menuItem.id}__${optSignature}__${payload.note.toLowerCase()}`;

    setCart((prev) => {
      const existingIdx = prev.findIndex((i) => i.cartKey === cartKey);
      if (existingIdx >= 0) {
        const next = [...prev];
        const curr = next[existingIdx];
        if (isWeight && curr.weightG != null) {
          const nextWeightG = Math.min(10000, curr.weightG + (payload.weightG ?? 0));
          next[existingIdx] = {
            ...curr,
            weightG: nextWeightG,
            unitPrice: calcWeightLineTotal(
              curr.menuItem.price_per_kg ?? 0,
              nextWeightG,
              curr.optionsPrice ?? 0
            ),
          };
        } else {
          next[existingIdx] = {
            ...curr,
            quantity: Math.min(99, curr.quantity + payload.quantity),
          };
        }
        return next;
      }
      return [...prev, { cartKey, ...payload }];
    });

    showToast(
      isWeight && payload.weightG != null
        ? `Đã thêm ${formatLang(payload.weightG)} ${payload.menuItem.name}`
        : `Đã thêm ${payload.quantity}x ${payload.menuItem.name}`
    );
  };

  const handleUpdateCartQty = (cartKey: string, delta: number) => {
    setCart((prev) =>
      prev
        .map((item) => {
          if (item.cartKey !== cartKey) return item;
          if (item.weightG != null) {
            const stepG = item.menuItem.step_g ?? 100;
            const minG = item.menuItem.min_weight_g ?? 100;
            const nextWeightG = item.weightG + delta * stepG;
            if (nextWeightG < minG) {
              return { ...item, quantity: 0 };
            }
            const clamped = Math.min(10000, nextWeightG);
            return {
              ...item,
              weightG: clamped,
              unitPrice: calcWeightLineTotal(
                item.menuItem.price_per_kg ?? 0,
                clamped,
                item.optionsPrice ?? 0
              ),
            };
          }
          return { ...item, quantity: item.quantity + delta };
        })
        .filter((item) => item.quantity > 0)
    );
  };

  const handleRemoveCartItem = (cartKey: string) => {
    setCart((prev) => prev.filter((item) => item.cartKey !== cartKey));
  };

  const handleSubmitOrder = async () => {
    if (cart.length === 0 || submittingOrder) return;
    if (!canPlaceOrder) {
      setSubmitError(
        !isTableOpen
          ? 'Bàn chưa được mở. Vui lòng bấm "Gọi nhân viên" để mở bàn.'
          : 'Quán đang tạm ngừng nhận order mới.'
      );
      return;
    }

    setSubmittingOrder(true);
    setSubmitError(null);

    if (!idempotencyKeyRef.current) {
      idempotencyKeyRef.current = crypto.randomUUID();
    }

    try {
      await createGuestOrder(
        token,
        cart.map((item) =>
          item.weightG != null
            ? {
                menuItemId: item.menuItem.id,
                weight_g: item.weightG,
                selectedOptionIds: item.selectedOptionIds,
                note: item.note,
              }
            : {
                menuItemId: item.menuItem.id,
                quantity: item.quantity,
                selectedOptionIds: item.selectedOptionIds,
                note: item.note,
              }
        ),
        idempotencyKeyRef.current
      );

      idempotencyKeyRef.current = null;
      setCart([]);
      setCartOpen(false);
      await Promise.all([fetchOrders(true), fetchBillData(true)]);
      setActiveTab('orders');
      showToast('Đã gửi order xuống bếp thành công!');
    } catch (err) {
      if (err instanceof ApiClientError) {
        setSubmitError(err.message);
        if (err.rawMessage.toLowerCase().includes('unavailable')) {
          refreshMenu();
        }
        if (err.status === 409 || err.status === 503) {
          refreshTableStatus();
        }
        if (err.status === 401) {
          setTableError(err.message);
        }
      } else {
        setSubmitError('Mất kết nối mạng. Vui lòng kiểm tra Wi-Fi và thử lại.');
      }
    } finally {
      setSubmittingOrder(false);
    }
  };

  const handleCancelOrder = async (orderId: string) => {
    setCancellingOrderId(orderId);
    try {
      await cancelGuestOrder(token, orderId);
      await Promise.all([fetchOrders(true), fetchBillData(true)]);
      showToast('Đã hủy đợt gọi món.');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Không thể hủy đơn này.');
    } finally {
      setCancellingOrderId(null);
    }
  };

  const handleSendServiceRequest = async (payload: {
    type: TableRequestType;
    note: string;
    label: string;
  }): Promise<string | null> => {
    try {
      const created = await createTableRequest(token, payload.type, payload.note);
      const reqItem: ServiceRequestItem = {
        id: created.id ?? crypto.randomUUID(),
        type: payload.type,
        label: payload.label,
        note: created.note ?? payload.note,
        createdAt: created.created_at ?? new Date().toISOString(),
      };
      setRecentServiceRequests((prev) => [reqItem, ...prev].slice(0, 3));
      showToast(
        payload.type === 'request_payment'
          ? `Đã gửi yêu cầu thanh toán cho Bàn ${String(table?.table_number ?? '').padStart(2, '0')}!`
          : 'Đã gửi yêu cầu gọi nhân viên xuống quầy!'
      );
      return null;
    } catch (err) {
      if (err instanceof ApiClientError) {
        if (err.status === 401) setTableError(err.message);
        return err.message;
      }
      return 'Mất kết nối mạng. Vui lòng thử lại.';
    }
  };

  if (loadingInit) {
    return (
      <div className="min-h-screen bg-shell-bg flex flex-col items-center justify-center px-6 text-center">
        <div className="w-16 h-16 rounded-2xl bg-brand-100 text-brand-600 flex items-center justify-center animate-pulse mb-4">
          <Flame className="w-8 h-8" />
        </div>
        <p className="text-lg font-bold text-shell-ink">Đang tải thực đơn bàn...</p>
        <p className="text-sm text-shell-muted mt-1">{SHOP_NAME}</p>
      </div>
    );
  }

  if (tableError || !table) {
    return (
      <div className="min-h-screen bg-shell-bg flex items-center justify-center px-5">
        <div className="max-w-md w-full bg-white rounded-3xl border border-shell-border shadow-soft p-7 text-center">
          <div className="w-16 h-16 rounded-2xl bg-red-50 text-red-600 flex items-center justify-center mx-auto mb-4">
            <AlertTriangle className="w-8 h-8" />
          </div>
          <h1 className="text-2xl font-extrabold text-shell-ink">Mã QR không hợp lệ</h1>
          <p className="text-base text-shell-muted mt-2 leading-relaxed">
            {tableError || 'Mã QR bàn không hợp lệ hoặc đã hết hạn.'}
          </p>
          <p className="text-sm text-shell-muted mt-2">
            Vui lòng quét lại mã QR đặt trên bàn hoặc báo nhân viên hỗ trợ.
          </p>
          <Link
            href="/"
            className="mt-6 inline-flex items-center justify-center h-12 px-6 rounded-xl bg-brand-600 hover:bg-brand-700 text-white font-bold text-base shadow transition"
          >
            Về danh sách bàn
          </Link>
        </div>
      </div>
    );
  }

  const activeOrderCount = orders.filter(
    (o) => o.status !== 'cancelled' && o.status !== 'paid'
  ).length;

  return (
    <div className="min-h-screen bg-shell-bg pb-28 overflow-x-hidden">
      <header className="bg-gradient-to-br from-brand-700 via-brand-600 to-amber-600 text-white px-3.5 sm:px-4 pt-4 pb-5 shadow-md">
        <div className="max-w-lg mx-auto">
          <div className="flex items-center justify-between gap-2">
            <div className="min-w-0">
              <div className="flex items-center gap-1.5 text-brand-100 text-xs font-semibold">
                <Flame className="w-3.5 h-3.5 text-amber-200 shrink-0" />
                <span className="truncate">{SHOP_NAME}</span>
              </div>
              <h1 className="text-xl sm:text-2xl font-extrabold tracking-tight mt-0.5 truncate">
                Bàn {String(table.table_number).padStart(2, '0')}
              </h1>
            </div>

            <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setServiceModal('call_staff')}
                className="h-11 px-2.5 sm:px-3 rounded-xl bg-white/15 hover:bg-white/25 active:bg-white/30 backdrop-blur-sm border border-white/25 text-white font-bold text-xs sm:text-sm inline-flex items-center gap-1.5 transition"
              >
                <BellRing className="w-4 h-4 text-amber-200 shrink-0" />
                <span>Gọi NV</span>
              </button>
              <button
                type="button"
                onClick={() => setServiceModal('request_payment')}
                className="h-11 px-2.5 sm:px-3 rounded-xl bg-white text-brand-700 hover:bg-brand-50 font-extrabold text-xs sm:text-sm inline-flex items-center gap-1.5 shadow-sm transition"
              >
                <Receipt className="w-4 h-4 shrink-0" />
                <span>Thanh toán</span>
              </button>
            </div>
          </div>

          {mockMode && (
            <div className="mt-3 rounded-xl bg-stone-950/25 border border-white/15 px-3 py-1.5 text-xs text-brand-50">
              DEV MOCK (NEXT_PUBLIC_USE_MOCK=true — tự động tắt ở production)
            </div>
          )}

          {/* 3-Tab Switcher: Thực đơn / Đơn đặt / Hóa đơn */}
          <div className="mt-4 grid grid-cols-3 gap-1.5 bg-black/15 p-1 rounded-2xl">
            <button
              type="button"
              onClick={() => setActiveTab('menu')}
              className={`h-11 rounded-xl font-bold text-xs sm:text-sm flex items-center justify-center gap-1.5 transition ${
                activeTab === 'menu'
                  ? 'bg-white text-brand-700 shadow-sm'
                  : 'text-white/90 hover:bg-white/10'
              }`}
            >
              <UtensilsCrossed className="w-4 h-4 shrink-0" />
              <span>Thực đơn</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setActiveTab('orders');
                fetchOrders(true);
              }}
              className={`h-11 rounded-xl font-bold text-xs sm:text-sm flex items-center justify-center gap-1.5 transition ${
                activeTab === 'orders'
                  ? 'bg-white text-brand-700 shadow-sm'
                  : 'text-white/90 hover:bg-white/10'
              }`}
            >
              <ClipboardList className="w-4 h-4 shrink-0" />
              <span>Đơn đặt</span>
              {activeOrderCount > 0 && (
                <span
                  className={`min-w-5 h-5 px-1 rounded-full text-[11px] font-extrabold flex items-center justify-center ${
                    activeTab === 'orders'
                      ? 'bg-brand-600 text-white'
                      : 'bg-amber-300 text-brand-900'
                  }`}
                >
                  {activeOrderCount}
                </span>
              )}
            </button>
            <button
              type="button"
              onClick={() => {
                setActiveTab('bill');
                fetchBillData(false);
              }}
              className={`h-11 rounded-xl font-bold text-xs sm:text-sm flex items-center justify-center gap-1.5 transition ${
                activeTab === 'bill'
                  ? 'bg-white text-brand-700 shadow-sm'
                  : 'text-white/90 hover:bg-white/10'
              }`}
            >
              <Receipt className="w-4 h-4 shrink-0" />
              <span>Hóa đơn</span>
            </button>
          </div>
        </div>
      </header>

      {/* Banner: Table session is NOT open */}
      {!isTableOpen && (
        <div className="max-w-lg mx-auto px-4 pt-3">
          <div className="bg-amber-50 border-2 border-amber-300 rounded-2xl p-4 space-y-2.5 text-amber-950">
            <div className="flex items-start gap-2.5">
              <Lock className="w-5 h-5 text-amber-700 shrink-0 mt-0.5" />
              <div>
                <p className="text-base font-extrabold">Bàn chưa được mở</p>
                <p className="text-sm text-amber-900 mt-0.5">
                  Quý khách có thể xem trước thực đơn và bấm <strong>Gọi nhân viên</strong> để mở bàn bắt đầu đặt món.
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setServiceModal('call_staff')}
              className="w-full h-11 rounded-xl bg-amber-600 hover:bg-amber-700 text-white font-bold text-sm inline-flex items-center justify-center gap-2 transition"
            >
              <BellRing className="w-4 h-4" />
              <span>Gọi nhân viên mở bàn</span>
            </button>
          </div>
        </div>
      )}

      {/* Banner: Restaurant temporarily paused ordering */}
      {!isOrderingEnabled && (
        <div className="max-w-lg mx-auto px-4 pt-3">
          <div className="bg-red-50 border-2 border-red-200 rounded-2xl p-4 flex items-start gap-2.5 text-red-900">
            <PauseCircle className="w-5 h-5 text-red-600 shrink-0 mt-0.5" />
            <div>
              <p className="text-base font-extrabold">Quán đang tạm ngừng nhận order</p>
              <p className="text-sm text-red-800 mt-0.5">
                Bếp đang quá tải hoặc tạm dừng nhận đơn mới. Quý khách vui lòng đợi ít phút hoặc gọi nhân viên hỗ trợ.
              </p>
            </div>
          </div>
        </div>
      )}

      {menuError && (
        <div className="max-w-lg mx-auto px-4 pt-3">
          <div className="bg-red-50 border border-red-200 rounded-2xl px-4 py-3 flex items-center justify-between gap-3 text-sm text-red-800">
            <span className="font-semibold">{menuError}</span>
            <button
              type="button"
              onClick={refreshMenu}
              className="px-3 py-1 rounded-lg bg-red-600 text-white font-bold text-xs shrink-0"
            >
              Thử lại
            </button>
          </div>
        </div>
      )}

      {recentServiceRequests.length > 0 && (
        <div className="max-w-lg mx-auto px-4 pt-3">
          <div className="bg-herb-50 border border-teal-200 rounded-2xl px-3.5 py-2.5 flex items-center justify-between gap-2 text-sm text-herb-700">
            <div className="flex items-center gap-2 min-w-0">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span className="font-semibold truncate">
                {recentServiceRequests[0].label} ({formatTime(recentServiceRequests[0].createdAt)})
              </span>
            </div>
            <button
              type="button"
              onClick={() => setRecentServiceRequests([])}
              aria-label="Ẩn thông báo"
              className="p-1 text-herb-700/70 hover:text-herb-700"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {activeTab === 'menu' ? (
        <>
          <div className="sticky top-0 z-20 bg-shell-bg/95 backdrop-blur-md border-b border-shell-border/80 pt-3 pb-2.5">
            <div className="max-w-lg mx-auto px-4 space-y-2.5">
              <div className="relative">
                <Search className="w-4 h-4 text-shell-muted absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="search"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Tìm món ốc, nghêu, sò, cua ghẹ..."
                  className="w-full h-11 pl-10 pr-9 rounded-xl bg-white border border-shell-border text-base text-shell-ink placeholder:text-stone-400 focus:outline-none focus:ring-2 focus:ring-brand-500"
                />
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => setSearchQuery('')}
                    aria-label="Xóa tìm kiếm"
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-stone-400 hover:text-shell-ink"
                  >
                    <X className="w-4 h-4" />
                  </button>
                )}
              </div>

              <nav
                aria-label="Nhóm món"
                className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-0.5"
              >
                <button
                  type="button"
                  onClick={() => setActiveCategoryId('all')}
                  className={`h-10 px-4 rounded-full text-sm font-bold whitespace-nowrap transition shrink-0 ${
                    activeCategoryId === 'all'
                      ? 'bg-brand-600 text-white shadow-sm'
                      : 'bg-white text-shell-ink border border-shell-border hover:border-brand-300'
                  }`}
                >
                  Tất cả
                </button>
                {categories.map((cat) => {
                  const active = activeCategoryId === cat.id;
                  return (
                    <button
                      key={cat.id}
                      type="button"
                      onClick={() => setActiveCategoryId(cat.id)}
                      className={`h-10 px-4 rounded-full text-sm font-bold whitespace-nowrap transition shrink-0 ${
                        active
                          ? 'bg-brand-600 text-white shadow-sm'
                          : 'bg-white text-shell-ink border border-shell-border hover:border-brand-300'
                      }`}
                    >
                      {cat.name}
                    </button>
                  );
                })}
              </nav>
            </div>
          </div>

          <main className="max-w-lg mx-auto px-4 pt-4 space-y-6">
            {filteredCategories.length === 0 ? (
              <div className="bg-white rounded-3xl border border-shell-border p-8 text-center">
                <p className="text-lg font-bold text-shell-ink">Không tìm thấy món phù hợp</p>
                <p className="text-sm text-shell-muted mt-1">
                  Thử xóa từ khóa hoặc chuyển sang nhóm &ldquo;Tất cả&rdquo;.
                </p>
              </div>
            ) : (
              filteredCategories.map((cat) => (
                <section key={cat.id} aria-labelledby={`cat-${cat.id}`}>
                  <div className="flex items-center justify-between mb-3 px-1">
                    <h2
                      id={`cat-${cat.id}`}
                      className="text-xl font-extrabold text-shell-ink tracking-tight"
                    >
                      {cat.name}
                    </h2>
                    <span className="text-xs font-semibold text-shell-muted bg-white border border-shell-border px-2.5 py-1 rounded-full">
                      {cat.menu_items.length} món
                    </span>
                  </div>

                  <div className="space-y-3">
                    {cat.menu_items.map((item) => (
                      <MenuCard
                        key={item.id}
                        item={item}
                        inCartQty={cartQtyByDish.get(item.id) ?? 0}
                        onSelect={handleSelectDish}
                      />
                    ))}
                  </div>
                </section>
              ))
            )}
          </main>
        </>
      ) : activeTab === 'orders' ? (
        <main className="max-w-lg mx-auto px-4 pt-4">
          <OrderStatusPanel
            orders={orders}
            menuMap={menuMap}
            loading={loadingOrders}
            realtimeConnected={realtimeConnected}
            lastUpdatedAt={lastUpdatedAt}
            cancellingOrderId={cancellingOrderId}
            onRefresh={() => fetchOrders(false)}
            onBackToMenu={() => setActiveTab('menu')}
            onRequestPayment={() => setServiceModal('request_payment')}
            onCancelOrder={handleCancelOrder}
          />
        </main>
      ) : (
        <main className="max-w-lg mx-auto px-4 pt-4">
          <BillPanel
            bill={bill}
            loading={loadingBill}
            onRefresh={() => fetchBillData(false)}
            onBackToMenu={() => setActiveTab('menu')}
            onRequestPayment={() => setServiceModal('request_payment')}
          />
        </main>
      )}

      {canPlaceOrder && (
        <CartBar
          totalCount={cartTotalCount}
          totalPrice={cartTotalPrice}
          onOpen={() => {
            setSubmitError(null);
            setCartOpen(true);
          }}
        />
      )}

      <ItemOptionsModal
        item={selectedDish}
        onClose={() => setSelectedDish(null)}
        onConfirm={handleAddToCart}
      />

      <CartSheet
        open={cartOpen}
        tableNumber={table.table_number}
        items={cart}
        submitting={submittingOrder}
        error={submitError}
        onClose={() => setCartOpen(false)}
        onUpdateQty={handleUpdateCartQty}
        onRemove={handleRemoveCartItem}
        onClear={() => setCart([])}
        onSubmitOrder={handleSubmitOrder}
      />

      <ServiceActionsModal
        mode={serviceModal}
        tableNumber={table.table_number}
        serverTotal={serverTableTotal}
        onClose={() => setServiceModal(null)}
        onSend={handleSendServiceRequest}
      />

      {toast && (
        <div
          role="status"
          className="fixed bottom-20 inset-x-4 z-50 flex justify-center pointer-events-none"
        >
          <div className="bg-stone-900 text-white px-4 py-3 rounded-2xl shadow-xl text-sm font-bold flex items-center gap-2 max-w-md">
            <CheckCircle2 className="w-4 h-4 text-amber-300 shrink-0" />
            <span>{toast}</span>
          </div>
        </div>
      )}
    </div>
  );
}
