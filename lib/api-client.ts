'use client';

import { createDemoSupabaseClient, getDemoCategoriesWithItems } from './demo-store';
import { isValidUuid, mapApiErrorToVietnamese } from './format';
import { createTableBrowserClient } from './supabase/client';
import type {
  AdminCategory,
  AdminTable,
  CategoryWithItems,
  ItemOption,
  MenuItem,
  OrderRecord,
  OrderStatus,
  TableInfo,
  TableRequestRecord,
  TableRequestType,
} from './types';

/**
 * Mock layer is strictly opt-in via NEXT_PUBLIC_USE_MOCK=true
 * and NEVER enabled in production builds.
 */
export function isMockEnabled(): boolean {
  return (
    process.env.NODE_ENV !== 'production' &&
    process.env.NEXT_PUBLIC_USE_MOCK === 'true'
  );
}

export class ApiClientError extends Error {
  status: number;
  rawMessage: string;

  constructor(status: number, rawMessage: string) {
    super(mapApiErrorToVietnamese(status, rawMessage));
    this.status = status;
    this.rawMessage = rawMessage;
  }
}

async function parseJsonOrThrow<T>(res: Response): Promise<T> {
  if (res.status === 204) return undefined as T;
  const text = await res.text();
  let parsed: unknown = null;
  if (text) {
    try {
      parsed = JSON.parse(text);
    } catch {
      parsed = { error: text };
    }
  }
  if (!res.ok) {
    const errMsg =
      parsed && typeof parsed === 'object' && 'error' in parsed
        ? String((parsed as { error: unknown }).error)
        : `HTTP ${res.status}`;
    throw new ApiClientError(res.status, errMsg);
  }
  return parsed as T;
}

function adminHeaders(accessToken: string): Record<string, string> {
  return {
    'Content-Type': 'application/json',
    Authorization: `Bearer ${accessToken}`,
  };
}

// ---------------- GUEST APIs ----------------

export async function fetchTableInfo(token: string): Promise<TableInfo> {
  if (!isValidUuid(token)) {
    throw new ApiClientError(401, 'Invalid table token');
  }

  if (isMockEnabled()) {
    const mock = createDemoSupabaseClient({ token });
    const { data, error } = await mock.from('tables').select('id,table_number').maybeSingle();
    if (error) throw new ApiClientError(400, error.message);
    if (!data) throw new ApiClientError(401, 'Invalid table token');
    return data as TableInfo;
  }

  // First try reading own table via Supabase RLS policy ("guest reads own table")
  const supabase = createTableBrowserClient(token);
  if (supabase) {
    const { data, error } = await supabase
      .from('tables')
      .select('id,table_number')
      .maybeSingle();
    if (error) throw new ApiClientError(400, error.message);
    if (!data) throw new ApiClientError(401, 'Invalid table token');
    return data as TableInfo;
  }

  // Fallback when browser Supabase env isn't set: verify token via GET /api/orders/status
  const check = await fetch('/api/orders/status', {
    headers: { 'x-table-token': token },
    cache: 'no-store',
  });
  await parseJsonOrThrow<OrderRecord[]>(check);
  return { id: token, table_number: 0 };
}

export async function fetchMenu(): Promise<CategoryWithItems[]> {
  if (isMockEnabled()) {
    return getDemoCategoriesWithItems();
  }
  const res = await fetch('/api/menu', { cache: 'no-store' });
  return parseJsonOrThrow<CategoryWithItems[]>(res);
}

export async function fetchGuestOrders(token: string): Promise<OrderRecord[]> {
  if (isMockEnabled()) {
    const mock = createDemoSupabaseClient({ token });
    const { data, error } = await mock.from('orders').select('*').order('created_at', { ascending: false });
    if (error) throw new ApiClientError(400, error.message);
    return (data ?? []) as OrderRecord[];
  }
  const res = await fetch('/api/orders/status', {
    headers: { 'x-table-token': token },
    cache: 'no-store',
  });
  return parseJsonOrThrow<OrderRecord[]>(res);
}

export async function createGuestOrder(
  token: string,
  items: { menuItemId: string; quantity: number; selectedOptionIds: string[]; note: string }[]
): Promise<{ id: string; status: OrderStatus; total_amount?: number }> {
  if (isMockEnabled()) {
    const mock = createDemoSupabaseClient({ token });
    const { data, error } = await mock.rpc('create_order', { p_items: items });
    if (error) {
      const status = error.message.includes('rate limit')
        ? 429
        : error.message.includes('token')
          ? 401
          : 400;
      throw new ApiClientError(status, error.message);
    }
    return data as { id: string; status: OrderStatus; total_amount?: number };
  }

  const res = await fetch('/api/orders', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-table-token': token,
    },
    body: JSON.stringify({ items }),
  });
  return parseJsonOrThrow(res);
}

export async function createTableRequest(
  token: string,
  type: TableRequestType
): Promise<TableRequestRecord> {
  if (isMockEnabled()) {
    const mock = createDemoSupabaseClient({ token });
    const { data: tbl, error: tblErr } = await mock.from('tables').select('id').single();
    if (tblErr || !tbl) throw new ApiClientError(401, 'Invalid table token');
    const { data, error } = await mock
      .from('table_requests')
      .insert({ table_id: (tbl as TableInfo).id, type })
      .select()
      .single();
    if (error) throw new ApiClientError(400, error.message);
    return data as TableRequestRecord;
  }

  const res = await fetch('/api/table-requests', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-table-token': token,
    },
    body: JSON.stringify({ type }),
  });
  return parseJsonOrThrow<TableRequestRecord>(res);
}

// ---------------- ADMIN: KITCHEN & REQUESTS ----------------

export async function fetchAdminOrders(
  accessToken: string,
  statuses: OrderStatus[] = ['new', 'preparing']
): Promise<OrderRecord[]> {
  if (isMockEnabled()) {
    const mock = createDemoSupabaseClient({ isAdmin: true });
    const { data, error } = await mock
      .from('orders')
      .select('*')
      .in('status', statuses)
      .order('created_at', { ascending: true });
    if (error) throw new ApiClientError(400, error.message);
    return (data ?? []) as OrderRecord[];
  }
  const qs = encodeURIComponent(statuses.join(','));
  const res = await fetch(`/api/admin/orders?status=${qs}`, {
    headers: adminHeaders(accessToken),
    cache: 'no-store',
  });
  return parseJsonOrThrow<OrderRecord[]>(res);
}

export async function updateOrderStatus(
  accessToken: string,
  orderId: string,
  status: OrderStatus
): Promise<OrderRecord> {
  if (isMockEnabled()) {
    const mock = createDemoSupabaseClient({ isAdmin: true });
    const { data, error } = await mock
      .from('orders')
      .update({ status })
      .eq('id', orderId)
      .select()
      .single();
    if (error) throw new ApiClientError(400, error.message);
    return data as OrderRecord;
  }
  const res = await fetch(`/api/orders/${encodeURIComponent(orderId)}/status`, {
    method: 'PATCH',
    headers: adminHeaders(accessToken),
    body: JSON.stringify({ status }),
  });
  return parseJsonOrThrow<OrderRecord>(res);
}

export async function fetchAdminTableRequests(
  accessToken: string,
  status: 'open' | 'done' = 'open'
): Promise<TableRequestRecord[]> {
  if (isMockEnabled()) {
    const mock = createDemoSupabaseClient({ isAdmin: true });
    const { data, error } = await mock
      .from('table_requests')
      .select('*')
      .eq('status', status)
      .order('created_at', { ascending: true });
    if (error) throw new ApiClientError(400, error.message);
    return (data ?? []) as TableRequestRecord[];
  }
  const res = await fetch(`/api/admin/table-requests?status=${status}`, {
    headers: adminHeaders(accessToken),
    cache: 'no-store',
  });
  return parseJsonOrThrow<TableRequestRecord[]>(res);
}

export async function completeTableRequest(
  accessToken: string,
  requestId: string
): Promise<TableRequestRecord> {
  if (isMockEnabled()) {
    const mock = createDemoSupabaseClient({ isAdmin: true });
    const { data, error } = await mock
      .from('table_requests')
      .update({ status: 'done' })
      .eq('id', requestId)
      .select()
      .single();
    if (error) throw new ApiClientError(400, error.message);
    return data as TableRequestRecord;
  }
  const res = await fetch(`/api/admin/table-requests/${encodeURIComponent(requestId)}`, {
    method: 'PATCH',
    headers: adminHeaders(accessToken),
    body: JSON.stringify({ status: 'done' }),
  });
  return parseJsonOrThrow<TableRequestRecord>(res);
}

// ---------------- ADMIN: CATEGORIES, MENU ITEMS, OPTIONS ----------------

export async function fetchAdminCategories(accessToken: string): Promise<AdminCategory[]> {
  if (isMockEnabled()) {
    const mock = createDemoSupabaseClient({ isAdmin: true });
    const { data, error } = await mock.from('categories').select('*').order('sort_order');
    if (error) throw new ApiClientError(400, error.message);
    return (data ?? []) as AdminCategory[];
  }
  const res = await fetch('/api/admin/categories', {
    headers: adminHeaders(accessToken),
    cache: 'no-store',
  });
  return parseJsonOrThrow<AdminCategory[]>(res);
}

export async function createAdminCategory(
  accessToken: string,
  body: { name: string; sort_order: number }
): Promise<AdminCategory> {
  if (isMockEnabled()) {
    const mock = createDemoSupabaseClient({ isAdmin: true });
    const { data, error } = await mock.from('categories').insert(body).select().single();
    if (error) throw new ApiClientError(400, error.message);
    return data as AdminCategory;
  }
  const res = await fetch('/api/admin/categories', {
    method: 'POST',
    headers: adminHeaders(accessToken),
    body: JSON.stringify(body),
  });
  return parseJsonOrThrow<AdminCategory>(res);
}

export async function updateAdminCategory(
  accessToken: string,
  categoryId: string,
  body: Partial<{ name: string; sort_order: number }>
): Promise<AdminCategory> {
  if (isMockEnabled()) {
    const mock = createDemoSupabaseClient({ isAdmin: true });
    const { data, error } = await mock
      .from('categories')
      .update(body)
      .eq('id', categoryId)
      .select()
      .single();
    if (error) throw new ApiClientError(400, error.message);
    return data as AdminCategory;
  }
  const res = await fetch(`/api/admin/categories/${encodeURIComponent(categoryId)}`, {
    method: 'PATCH',
    headers: adminHeaders(accessToken),
    body: JSON.stringify(body),
  });
  return parseJsonOrThrow<AdminCategory>(res);
}

export async function deleteAdminCategory(accessToken: string, categoryId: string): Promise<void> {
  if (isMockEnabled()) {
    const mock = createDemoSupabaseClient({ isAdmin: true });
    const { error } = await mock.from('categories').delete().eq('id', categoryId);
    if (error) throw new ApiClientError(400, error.message);
    return;
  }
  const res = await fetch(`/api/admin/categories/${encodeURIComponent(categoryId)}`, {
    method: 'DELETE',
    headers: adminHeaders(accessToken),
  });
  await parseJsonOrThrow<void>(res);
}

export async function fetchAdminMenuItems(accessToken: string): Promise<MenuItem[]> {
  if (isMockEnabled()) {
    const mock = createDemoSupabaseClient({ isAdmin: true });
    const { data, error } = await mock.from('menu_items').select('*,item_options(*)');
    if (error) throw new ApiClientError(400, error.message);
    return (data ?? []) as MenuItem[];
  }
  const res = await fetch('/api/admin/menu-items', {
    headers: adminHeaders(accessToken),
    cache: 'no-store',
  });
  return parseJsonOrThrow<MenuItem[]>(res);
}

export async function createAdminMenuItem(
  accessToken: string,
  body: {
    category_id: string;
    name: string;
    description: string;
    price: number;
    image_url: string | null;
    is_available: boolean;
  }
): Promise<MenuItem> {
  if (isMockEnabled()) {
    const mock = createDemoSupabaseClient({ isAdmin: true });
    const { data, error } = await mock.from('menu_items').insert(body).select().single();
    if (error) throw new ApiClientError(400, error.message);
    return data as MenuItem;
  }
  const res = await fetch('/api/admin/menu-items', {
    method: 'POST',
    headers: adminHeaders(accessToken),
    body: JSON.stringify(body),
  });
  return parseJsonOrThrow<MenuItem>(res);
}

export async function updateAdminMenuItem(
  accessToken: string,
  itemId: string,
  body: Partial<{
    category_id: string;
    name: string;
    description: string;
    price: number;
    image_url: string | null;
    is_available: boolean;
  }>
): Promise<MenuItem> {
  if (isMockEnabled()) {
    const mock = createDemoSupabaseClient({ isAdmin: true });
    const { data, error } = await mock
      .from('menu_items')
      .update(body)
      .eq('id', itemId)
      .select()
      .single();
    if (error) throw new ApiClientError(400, error.message);
    return data as MenuItem;
  }
  const res = await fetch(`/api/admin/menu-items/${encodeURIComponent(itemId)}`, {
    method: 'PATCH',
    headers: adminHeaders(accessToken),
    body: JSON.stringify(body),
  });
  return parseJsonOrThrow<MenuItem>(res);
}

export async function deleteAdminMenuItem(accessToken: string, itemId: string): Promise<void> {
  if (isMockEnabled()) {
    const mock = createDemoSupabaseClient({ isAdmin: true });
    const { error } = await mock.from('menu_items').delete().eq('id', itemId);
    if (error) throw new ApiClientError(400, error.message);
    return;
  }
  const res = await fetch(`/api/admin/menu-items/${encodeURIComponent(itemId)}`, {
    method: 'DELETE',
    headers: adminHeaders(accessToken),
  });
  await parseJsonOrThrow<void>(res);
}

export async function createAdminItemOption(
  accessToken: string,
  body: {
    menu_item_id: string;
    name: string;
    option_group: ItemOption['option_group'];
    price_delta: number;
  }
): Promise<ItemOption> {
  if (isMockEnabled()) {
    const mock = createDemoSupabaseClient({ isAdmin: true });
    const { data, error } = await mock.from('item_options').insert(body).select().single();
    if (error) throw new ApiClientError(400, error.message);
    return data as ItemOption;
  }
  const res = await fetch('/api/admin/item-options', {
    method: 'POST',
    headers: adminHeaders(accessToken),
    body: JSON.stringify(body),
  });
  return parseJsonOrThrow<ItemOption>(res);
}

export async function deleteAdminItemOption(accessToken: string, optionId: string): Promise<void> {
  if (isMockEnabled()) {
    const mock = createDemoSupabaseClient({ isAdmin: true });
    const { error } = await mock.from('item_options').delete().eq('id', optionId);
    if (error) throw new ApiClientError(400, error.message);
    return;
  }
  const res = await fetch(`/api/admin/item-options/${encodeURIComponent(optionId)}`, {
    method: 'DELETE',
    headers: adminHeaders(accessToken),
  });
  await parseJsonOrThrow<void>(res);
}

// ---------------- ADMIN: TABLES & QR ----------------

export async function fetchAdminTables(accessToken: string): Promise<AdminTable[]> {
  if (isMockEnabled()) {
    const mock = createDemoSupabaseClient({ isAdmin: true });
    const { data, error } = await mock.from('tables').select('*').order('table_number');
    if (error) throw new ApiClientError(400, error.message);
    return (data ?? []) as AdminTable[];
  }
  const res = await fetch('/api/admin/tables', {
    headers: adminHeaders(accessToken),
    cache: 'no-store',
  });
  return parseJsonOrThrow<AdminTable[]>(res);
}

export async function createAdminTable(
  accessToken: string,
  table_number: number
): Promise<AdminTable> {
  if (isMockEnabled()) {
    const mock = createDemoSupabaseClient({ isAdmin: true });
    const { data, error } = await mock.from('tables').insert({ table_number }).select().single();
    if (error) throw new ApiClientError(400, error.message);
    return data as AdminTable;
  }
  const res = await fetch('/api/admin/tables', {
    method: 'POST',
    headers: adminHeaders(accessToken),
    body: JSON.stringify({ table_number }),
  });
  return parseJsonOrThrow<AdminTable>(res);
}

export async function updateAdminTable(
  accessToken: string,
  tableId: string,
  table_number: number
): Promise<AdminTable> {
  if (isMockEnabled()) {
    const mock = createDemoSupabaseClient({ isAdmin: true });
    const { data, error } = await mock
      .from('tables')
      .update({ table_number })
      .eq('id', tableId)
      .select()
      .single();
    if (error) throw new ApiClientError(400, error.message);
    return data as AdminTable;
  }
  const res = await fetch(`/api/admin/tables/${encodeURIComponent(tableId)}`, {
    method: 'PATCH',
    headers: adminHeaders(accessToken),
    body: JSON.stringify({ table_number }),
  });
  return parseJsonOrThrow<AdminTable>(res);
}

export async function deleteAdminTable(accessToken: string, tableId: string): Promise<void> {
  if (isMockEnabled()) {
    const mock = createDemoSupabaseClient({ isAdmin: true });
    const { error } = await mock.from('tables').delete().eq('id', tableId);
    if (error) throw new ApiClientError(400, error.message);
    return;
  }
  const res = await fetch(`/api/admin/tables/${encodeURIComponent(tableId)}`, {
    method: 'DELETE',
    headers: adminHeaders(accessToken),
  });
  await parseJsonOrThrow<void>(res);
}

export async function rotateAdminTableToken(
  accessToken: string,
  tableId: string
): Promise<AdminTable> {
  if (isMockEnabled()) {
    const mock = createDemoSupabaseClient({ isAdmin: true });
    const { data, error } = await mock.rpc('rotate_table_token', { target_table_id: tableId });
    if (error) throw new ApiClientError(400, error.message);
    return data as AdminTable;
  }
  const res = await fetch(`/api/admin/tables/${encodeURIComponent(tableId)}/token`, {
    method: 'POST',
    headers: adminHeaders(accessToken),
    body: JSON.stringify({}),
  });
  return parseJsonOrThrow<AdminTable>(res);
}
