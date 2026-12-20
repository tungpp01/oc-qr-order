import type {
  AdminCategory,
  AdminTable,
  CategoryWithItems,
  ItemOption,
  MenuItem,
  OrderRecord,
  OrderStatus,
  TableRequestRecord,
  TableRequestType,
} from './types';

export const DEMO_ADMIN_TOKEN = 'demo-admin-jwt-token';
const DEFAULT_MOCK_RATE_LIMIT = 10;

export const SEED_TABLES: AdminTable[] = Array.from({ length: 15 }, (_, idx) => {
  const num = idx + 1;
  const pad = String(num).padStart(2, '0');
  return {
    id: `10000000-0000-0000-0000-0000000000${pad}`,
    table_number: num,
    token: `20000000-0000-0000-0000-0000000000${pad}`,
  };
});

const INITIAL_CATEGORIES: AdminCategory[] = [
  { id: '30000000-0000-0000-0000-000000000001', name: 'Ốc', sort_order: 1 },
  { id: '30000000-0000-0000-0000-000000000002', name: 'Món nướng', sort_order: 2 },
  { id: '30000000-0000-0000-0000-000000000003', name: 'Món lẩu', sort_order: 3 },
  { id: '30000000-0000-0000-0000-000000000004', name: 'Khác', sort_order: 4 },
];

const INITIAL_ITEMS: Omit<MenuItem, 'item_options'>[] = [
  { id: '40000000-0000-0000-0000-000000000001', category_id: '30000000-0000-0000-0000-000000000001', name: 'Ốc hương xào bơ tỏi', description: 'Ốc hương tươi xào bơ tỏi thơm', price: 120000, image_url: null, is_available: true, created_at: '2026-12-16T10:00:00.000Z' },
  { id: '40000000-0000-0000-0000-000000000002', category_id: '30000000-0000-0000-0000-000000000001', name: 'Ốc hương cháy tỏi', description: 'Ốc hương rang tỏi', price: 120000, image_url: null, is_available: true, created_at: '2026-12-16T10:01:00.000Z' },
  { id: '40000000-0000-0000-0000-000000000003', category_id: '30000000-0000-0000-0000-000000000001', name: 'Ốc hương hấp sả', description: 'Hấp cùng sả tươi', price: 110000, image_url: null, is_available: true, created_at: '2026-12-16T10:02:00.000Z' },
  { id: '40000000-0000-0000-0000-000000000004', category_id: '30000000-0000-0000-0000-000000000001', name: 'Ốc móng tay xào rau muống', description: 'Rau muống giòn', price: 85000, image_url: null, is_available: true, created_at: '2026-12-16T10:03:00.000Z' },
  { id: '40000000-0000-0000-0000-000000000005', category_id: '30000000-0000-0000-0000-000000000001', name: 'Ốc móng tay xào me', description: 'Vị me chua ngọt', price: 85000, image_url: null, is_available: true, created_at: '2026-12-16T10:04:00.000Z' },
  { id: '40000000-0000-0000-0000-000000000007', category_id: '30000000-0000-0000-0000-000000000001', name: 'Nghêu hấp sả', description: 'Nghêu tươi hấp sả ớt', price: 70000, image_url: null, is_available: true, created_at: '2026-12-16T10:06:00.000Z' },
  { id: '40000000-0000-0000-0000-000000000008', category_id: '30000000-0000-0000-0000-000000000001', name: 'Sò huyết rang me', description: 'Sò huyết sốt me', price: 95000, image_url: null, is_available: true, created_at: '2026-12-16T10:07:00.000Z' },
  { id: '40000000-0000-0000-0000-000000000010', category_id: '30000000-0000-0000-0000-000000000001', name: 'Cua rang me', description: 'Cua tươi sốt me', price: 180000, image_url: null, is_available: true, created_at: '2026-12-16T10:09:00.000Z' },
  { id: '40000000-0000-0000-0000-000000000011', category_id: '30000000-0000-0000-0000-000000000001', name: 'Ghẹ hấp bia', description: 'Ghẹ hấp bia thơm ngọt', price: 160000, image_url: null, is_available: true, created_at: '2026-12-16T10:10:00.000Z' },
  { id: '40000000-0000-0000-0000-000000000012', category_id: '30000000-0000-0000-0000-000000000001', name: 'Càng ghẹ rang muối', description: 'Càng ghẹ giòn mặn', price: 130000, image_url: null, is_available: true, created_at: '2026-12-16T10:11:00.000Z' },
  { id: '40000000-0000-0000-0000-000000000006', category_id: '30000000-0000-0000-0000-000000000002', name: 'Ốc móng tay nướng mỡ hành', description: 'Nướng mỡ hành đậu phộng', price: 90000, image_url: null, is_available: true, created_at: '2026-12-16T10:05:00.000Z' },
  { id: '40000000-0000-0000-0000-000000000009', category_id: '30000000-0000-0000-0000-000000000002', name: 'Sò điệp nướng phô mai', description: 'Sò điệp nướng béo thơm', price: 110000, image_url: null, is_available: true, created_at: '2026-12-16T10:08:00.000Z' },
  { id: '40000000-0000-0000-0000-000000000015', category_id: '30000000-0000-0000-0000-000000000002', name: 'Đậu bắp nướng', description: 'Đậu bắp nướng mỡ hành', price: 40000, image_url: null, is_available: true, created_at: '2026-12-16T10:14:00.000Z' },
  { id: '40000000-0000-0000-0000-000000000018', category_id: '30000000-0000-0000-0000-000000000003', name: 'Lẩu thái hải sản', description: 'Nước lẩu chua cay cùng tôm, mực, nghêu và rau tươi', price: 280000, image_url: null, is_available: true, created_at: '2026-12-16T10:15:00.000Z' },
  { id: '40000000-0000-0000-0000-000000000019', category_id: '30000000-0000-0000-0000-000000000003', name: 'Lẩu ốc chuối đậu', description: 'Nước lẩu thanh đậm đà kèm ốc tươi, đậu phụ và chuối xanh', price: 260000, image_url: null, is_available: true, created_at: '2026-12-16T10:16:00.000Z' },
  { id: '40000000-0000-0000-0000-000000000013', category_id: '30000000-0000-0000-0000-000000000004', name: 'Rau muống xào tỏi', description: 'Rau muống xào tỏi', price: 45000, image_url: null, is_available: true, created_at: '2026-12-16T10:12:00.000Z' },
  { id: '40000000-0000-0000-0000-000000000014', category_id: '30000000-0000-0000-0000-000000000004', name: 'Bánh mì', description: 'Bánh mì nóng giòn', price: 10000, image_url: null, is_available: true, created_at: '2026-12-16T10:13:00.000Z' },
  { id: '40000000-0000-0000-0000-000000000016', category_id: '30000000-0000-0000-0000-000000000004', name: 'Bia Tiger lon', description: 'Bia ướp lạnh uống kèm hải sản', price: 25000, image_url: null, is_available: true, created_at: '2026-12-16T10:17:00.000Z' },
  { id: '40000000-0000-0000-0000-000000000017', category_id: '30000000-0000-0000-0000-000000000004', name: 'Trà tắc mật ong', description: 'Ly trà tắc mát lạnh', price: 20000, image_url: null, is_available: true, created_at: '2026-12-16T10:18:00.000Z' },
];

const INITIAL_OPTIONS: ItemOption[] = [
  { id: '50000000-0000-0000-0000-000000000001', menu_item_id: '40000000-0000-0000-0000-000000000001', name: 'Không cay', option_group: 'spice', price_delta: 0 },
  { id: '50000000-0000-0000-0000-000000000002', menu_item_id: '40000000-0000-0000-0000-000000000001', name: 'Cay vừa', option_group: 'spice', price_delta: 0 },
  { id: '50000000-0000-0000-0000-000000000003', menu_item_id: '40000000-0000-0000-0000-000000000001', name: 'Cay nhiều', option_group: 'spice', price_delta: 0 },
  { id: '50000000-0000-0000-0000-000000000004', menu_item_id: '40000000-0000-0000-0000-000000000004', name: 'Xào tỏi', option_group: 'preparation', price_delta: 0 },
  { id: '50000000-0000-0000-0000-000000000005', menu_item_id: '40000000-0000-0000-0000-000000000004', name: 'Xào me', option_group: 'sauce', price_delta: 0 },
  { id: '50000000-0000-0000-0000-000000000006', menu_item_id: '40000000-0000-0000-0000-000000000007', name: 'Ít cay', option_group: 'spice', price_delta: 0 },
];

interface DemoDbState {
  tables: AdminTable[];
  categories: AdminCategory[];
  menu_items: Omit<MenuItem, 'item_options'>[];
  item_options: ItemOption[];
  orders: OrderRecord[];
  table_requests: TableRequestRecord[];
}

function createInitialDb(): DemoDbState {
  const now = new Date();
  const t1 = new Date(now.getTime() - 4 * 60_000).toISOString();
  const t2 = new Date(now.getTime() - 9 * 60_000).toISOString();
  return {
    tables: SEED_TABLES.map((t) => ({ ...t })),
    categories: INITIAL_CATEGORIES.map((c) => ({ ...c })),
    menu_items: INITIAL_ITEMS.map((m) => ({ ...m })),
    item_options: INITIAL_OPTIONS.map((o) => ({ ...o })),
    orders: [
      {
        id: '60000000-0000-0000-0000-000000000001',
        table_id: '10000000-0000-0000-0000-000000000002',
        status: 'new',
        total_amount: 210000,
        created_at: t1,
        updated_at: t1,
        order_items: [
          {
            id: '70000000-0000-0000-0000-000000000001',
            menu_item_id: '40000000-0000-0000-0000-000000000001',
            quantity: 1,
            selected_options: [{ id: '50000000-0000-0000-0000-000000000003', name: 'Cay nhiều', optionGroup: 'spice', priceDelta: 0 }],
            note: 'Nhiều tỏi phi',
            unit_price: 120000,
            options_price: 0,
            line_total: 120000,
          },
          {
            id: '70000000-0000-0000-0000-000000000002',
            menu_item_id: '40000000-0000-0000-0000-000000000006',
            quantity: 1,
            selected_options: [],
            note: '',
            unit_price: 90000,
            options_price: 0,
            line_total: 90000,
          },
        ],
      },
      {
        id: '60000000-0000-0000-0000-000000000002',
        table_id: '10000000-0000-0000-0000-000000000005',
        status: 'preparing',
        total_amount: 180000,
        created_at: t2,
        updated_at: t1,
        order_items: [
          {
            id: '70000000-0000-0000-0000-000000000003',
            menu_item_id: '40000000-0000-0000-0000-000000000010',
            quantity: 1,
            selected_options: [],
            note: 'Đập sẵn càng',
            unit_price: 180000,
            options_price: 0,
            line_total: 180000,
          },
        ],
      },
    ],
    table_requests: [
      {
        id: '80000000-0000-0000-0000-000000000001',
        table_id: '10000000-0000-0000-0000-000000000003',
        type: 'call_staff',
        note: 'Xin thêm đá lạnh',
        status: 'open',
        created_at: t1,
        completed_at: null,
      },
    ],
  };
}

const globalForDemo = globalThis as unknown as { __ocFullDemoDb?: DemoDbState };
function getDb(): DemoDbState {
  if (!globalForDemo.__ocFullDemoDb) {
    globalForDemo.__ocFullDemoDb = createInitialDb();
  }
  return globalForDemo.__ocFullDemoDb;
}

export function getDemoCategoriesWithItems(): CategoryWithItems[] {
  const db = getDb();
  return [...db.categories]
    .sort((a, b) => a.sort_order - b.sort_order)
    .map((cat) => ({
      ...cat,
      menu_items: db.menu_items
        .filter((m) => m.category_id === cat.id)
        .map((m) => ({
          ...m,
          item_options: db.item_options.filter((o) => o.menu_item_id === m.id),
        })),
    }));
}

function isValidStatusTransition(from: OrderStatus, to: OrderStatus): boolean {
  if (from === to) return true;
  if (from === 'new' && (to === 'preparing' || to === 'cancelled')) return true;
  if (from === 'preparing' && (to === 'served' || to === 'cancelled')) return true;
  if (from === 'served' && to === 'paid') return true;
  return false;
}

type Filter = { type: 'eq'; col: string; val: unknown } | { type: 'in'; col: string; vals: unknown[] };

function createQueryBuilder(table: string, ctx: { token?: string | null; isAdmin?: boolean }) {
  const db = getDb();
  let mode: 'select' | 'insert' | 'update' | 'delete' = 'select';
  let payload: Record<string, unknown> | null = null;
  const filters: Filter[] = [];
  let orderBy: { col: string; ascending: boolean } | null = null;
  let singleMode: 'none' | 'single' | 'maybeSingle' = 'none';

  const execute = async (): Promise<{ data: unknown; error: { message: string } | null }> => {
    const guestTable = ctx.token
      ? db.tables.find((t) => t.token.toLowerCase() === ctx.token!.toLowerCase()) ?? null
      : null;

    if (table === 'tables') {
      if (mode === 'select') {
        let rows = ctx.isAdmin ? [...db.tables] : guestTable ? [{ ...guestTable }] : [];
        for (const f of filters) {
          if (f.type === 'eq') {
            rows = rows.filter((r) => (r as unknown as Record<string, unknown>)[f.col] === f.val);
          }
        }
        if (orderBy) {
          rows.sort((a, b) => (orderBy!.ascending ? a.table_number - b.table_number : b.table_number - a.table_number));
        }
        if (singleMode === 'single') {
          return rows[0] ? { data: rows[0], error: null } : { data: null, error: { message: 'No rows found' } };
        }
        if (singleMode === 'maybeSingle') return { data: rows[0] ?? null, error: null };
        return { data: rows, error: null };
      }
      if (mode === 'insert' && payload) {
        const num = Number(payload.table_number);
        if (db.tables.some((t) => t.table_number === num)) {
          return { data: null, error: { message: `Số bàn ${num} đã tồn tại` } };
        }
        const created: AdminTable = { id: crypto.randomUUID(), table_number: num, token: crypto.randomUUID() };
        db.tables.push(created);
        return { data: created, error: null };
      }
      if (mode === 'update' && payload) {
        const id = filters.find((f) => f.type === 'eq' && f.col === 'id') as { val: string } | undefined;
        const target = db.tables.find((t) => t.id === id?.val);
        if (!target) return { data: null, error: { message: 'Không tìm thấy bàn' } };
        const num = Number(payload.table_number);
        if (db.tables.some((t) => t.table_number === num && t.id !== target.id)) {
          return { data: null, error: { message: `Số bàn ${num} đã tồn tại` } };
        }
        target.table_number = num;
        return { data: { ...target }, error: null };
      }
      if (mode === 'delete') {
        const id = filters.find((f) => f.type === 'eq' && f.col === 'id') as { val: string } | undefined;
        if (db.orders.some((o) => o.table_id === id?.val) || db.table_requests.some((r) => r.table_id === id?.val)) {
          return { data: null, error: { message: 'Không thể xóa bàn đã có order hoặc yêu cầu phục vụ' } };
        }
        db.tables = db.tables.filter((t) => t.id !== id?.val);
        return { data: null, error: null };
      }
    }

    if (table === 'categories') {
      if (mode === 'select') {
        const rows = [...db.categories].sort((a, b) => a.sort_order - b.sort_order);
        return { data: rows, error: null };
      }
      if (mode === 'insert' && payload) {
        const name = String(payload.name ?? '').trim();
        if (db.categories.some((c) => c.name.toLowerCase() === name.toLowerCase())) {
          return { data: null, error: { message: 'Tên nhóm món đã tồn tại' } };
        }
        const created: AdminCategory = {
          id: crypto.randomUUID(),
          name,
          sort_order: Number(payload.sort_order ?? 0),
        };
        db.categories.push(created);
        return { data: created, error: null };
      }
      if (mode === 'update' && payload) {
        const id = filters.find((f) => f.type === 'eq' && f.col === 'id') as { val: string } | undefined;
        const target = db.categories.find((c) => c.id === id?.val);
        if (!target) return { data: null, error: { message: 'Không tìm thấy nhóm' } };
        if (payload.name !== undefined) target.name = String(payload.name);
        if (payload.sort_order !== undefined) target.sort_order = Number(payload.sort_order);
        return { data: { ...target }, error: null };
      }
      if (mode === 'delete') {
        const id = filters.find((f) => f.type === 'eq' && f.col === 'id') as { val: string } | undefined;
        if (db.menu_items.some((m) => m.category_id === id?.val)) {
          return { data: null, error: { message: 'Không thể xóa nhóm đang còn món ăn' } };
        }
        db.categories = db.categories.filter((c) => c.id !== id?.val);
        return { data: null, error: null };
      }
    }

    if (table === 'menu_items') {
      if (mode === 'select') {
        const rows = db.menu_items.map((m) => ({
          ...m,
          item_options: db.item_options.filter((o) => o.menu_item_id === m.id),
        }));
        return { data: rows, error: null };
      }
      if (mode === 'insert' && payload) {
        const created = {
          id: crypto.randomUUID(),
          category_id: String(payload.category_id),
          name: String(payload.name),
          description: String(payload.description ?? ''),
          price: Number(payload.price),
          image_url: (payload.image_url as string | null) ?? null,
          is_available: payload.is_available !== undefined ? Boolean(payload.is_available) : true,
          created_at: new Date().toISOString(),
        };
        db.menu_items.push(created);
        return { data: { ...created, item_options: [] }, error: null };
      }
      if (mode === 'update' && payload) {
        const id = filters.find((f) => f.type === 'eq' && f.col === 'id') as { val: string } | undefined;
        const target = db.menu_items.find((m) => m.id === id?.val);
        if (!target) return { data: null, error: { message: 'Không tìm thấy món' } };
        if (payload.category_id !== undefined) target.category_id = String(payload.category_id);
        if (payload.name !== undefined) target.name = String(payload.name);
        if (payload.description !== undefined) target.description = String(payload.description);
        if (payload.price !== undefined) target.price = Number(payload.price);
        if (payload.image_url !== undefined) target.image_url = payload.image_url as string | null;
        if (payload.is_available !== undefined) target.is_available = Boolean(payload.is_available);
        return { data: { ...target }, error: null };
      }
      if (mode === 'delete') {
        const id = filters.find((f) => f.type === 'eq' && f.col === 'id') as { val: string } | undefined;
        db.menu_items = db.menu_items.filter((m) => m.id !== id?.val);
        db.item_options = db.item_options.filter((o) => o.menu_item_id !== id?.val);
        return { data: null, error: null };
      }
    }

    if (table === 'item_options') {
      if (mode === 'select') {
        return { data: [...db.item_options], error: null };
      }
      if (mode === 'insert' && payload) {
        const created: ItemOption = {
          id: crypto.randomUUID(),
          menu_item_id: String(payload.menu_item_id),
          name: String(payload.name),
          option_group: payload.option_group as ItemOption['option_group'],
          price_delta: Number(payload.price_delta ?? 0),
        };
        db.item_options.push(created);
        return { data: created, error: null };
      }
      if (mode === 'update' && payload) {
        const id = filters.find((f) => f.type === 'eq' && f.col === 'id') as { val: string } | undefined;
        const target = db.item_options.find((o) => o.id === id?.val);
        if (!target) return { data: null, error: { message: 'Không tìm thấy tùy chọn' } };
        if (payload.name !== undefined) target.name = String(payload.name);
        if (payload.option_group !== undefined) target.option_group = payload.option_group as ItemOption['option_group'];
        if (payload.price_delta !== undefined) target.price_delta = Number(payload.price_delta);
        return { data: { ...target }, error: null };
      }
      if (mode === 'delete') {
        const id = filters.find((f) => f.type === 'eq' && f.col === 'id') as { val: string } | undefined;
        db.item_options = db.item_options.filter((o) => o.id !== id?.val);
        return { data: null, error: null };
      }
    }

    if (table === 'orders') {
      if (mode === 'select') {
        let rows = ctx.isAdmin
          ? [...db.orders]
          : guestTable
            ? db.orders.filter((o) => o.table_id === guestTable.id)
            : [];
        for (const f of filters) {
          if (f.type === 'eq') rows = rows.filter((r) => (r as unknown as Record<string, unknown>)[f.col] === f.val);
          if (f.type === 'in') rows = rows.filter((r) => f.vals.includes((r as unknown as Record<string, unknown>)[f.col]));
        }
        const enriched = rows.map((o) => {
          const tbl = db.tables.find((t) => t.id === o.table_id);
          return {
            ...o,
            tables: tbl ? { table_number: tbl.table_number } : null,
            order_items: o.order_items.map((oi) => {
              const dish = db.menu_items.find((m) => m.id === oi.menu_item_id);
              return { ...oi, menu_items: dish ? { name: dish.name } : null };
            }),
          };
        });
        if (orderBy) {
          enriched.sort((a, b) =>
            orderBy!.ascending
              ? a.created_at.localeCompare(b.created_at)
              : b.created_at.localeCompare(a.created_at)
          );
        }
        return { data: enriched, error: null };
      }
      if (mode === 'update' && payload) {
        const id = filters.find((f) => f.type === 'eq' && f.col === 'id') as { val: string } | undefined;
        const target = db.orders.find((o) => o.id === id?.val);
        if (!target) return { data: null, error: { message: 'Không tìm thấy order' } };
        const nextStatus = payload.status as OrderStatus;
        if (!isValidStatusTransition(target.status, nextStatus)) {
          return { data: null, error: { message: `invalid order status transition: ${target.status} -> ${nextStatus}` } };
        }
        target.status = nextStatus;
        target.updated_at = new Date().toISOString();
        return { data: { ...target }, error: null };
      }
    }

    if (table === 'table_requests') {
      if (mode === 'select') {
        let rows = ctx.isAdmin
          ? [...db.table_requests]
          : guestTable
            ? db.table_requests.filter((r) => r.table_id === guestTable.id)
            : [];
        for (const f of filters) {
          if (f.type === 'eq') rows = rows.filter((r) => (r as unknown as Record<string, unknown>)[f.col] === f.val);
        }
        const enriched = rows.map((r) => {
          const tbl = db.tables.find((t) => t.id === r.table_id);
          return { ...r, tables: tbl ? { table_number: tbl.table_number } : null };
        });
        enriched.sort((a, b) => a.created_at.localeCompare(b.created_at));
        return { data: enriched, error: null };
      }
      if (mode === 'insert' && payload) {
        const rawNote = typeof payload.note === 'string' ? payload.note.trim() : '';
        if (rawNote.length > 100) {
          return { data: null, error: { message: 'note must be at most 100 characters' } };
        }
        const created: TableRequestRecord = {
          id: crypto.randomUUID(),
          table_id: String(payload.table_id),
          type: payload.type as TableRequestType,
          note: rawNote,
          status: 'open',
          created_at: new Date().toISOString(),
          completed_at: null,
        };
        db.table_requests.push(created);
        return { data: created, error: null };
      }
      if (mode === 'update' && payload) {
        const id = filters.find((f) => f.type === 'eq' && f.col === 'id') as { val: string } | undefined;
        const target = db.table_requests.find((r) => r.id === id?.val);
        if (!target) return { data: null, error: { message: 'Không tìm thấy yêu cầu' } };
        target.status = payload.status as TableRequestRecord['status'];
        target.completed_at = target.status === 'done' ? new Date().toISOString() : null;
        return { data: { ...target }, error: null };
      }
    }

    return { data: null, error: { message: `Unsupported demo query on ${table}` } };
  };

  const builder = {
    select(_columns?: string) {
      return builder;
    },
    insert(data: Record<string, unknown>) {
      mode = 'insert';
      payload = data;
      return builder;
    },
    update(data: Record<string, unknown>) {
      mode = 'update';
      payload = data;
      return builder;
    },
    delete() {
      mode = 'delete';
      return builder;
    },
    eq(col: string, val: unknown) {
      filters.push({ type: 'eq', col, val });
      return builder;
    },
    in(col: string, vals: unknown[]) {
      filters.push({ type: 'in', col, vals });
      return builder;
    },
    order(col: string, opts?: { ascending?: boolean }) {
      orderBy = { col, ascending: opts?.ascending !== false };
      return builder;
    },
    single() {
      singleMode = 'single';
      return execute();
    },
    maybeSingle() {
      singleMode = 'maybeSingle';
      return execute();
    },
    then<TResult1 = { data: unknown; error: { message: string } | null }, TResult2 = never>(
      onfulfilled?: ((value: { data: unknown; error: { message: string } | null }) => TResult1 | PromiseLike<TResult1>) | null,
      onrejected?: ((reason: unknown) => TResult2 | PromiseLike<TResult2>) | null
    ) {
      return execute().then(onfulfilled, onrejected);
    },
  };

  return builder;
}

export function createDemoSupabaseClient(ctx: { token?: string | null; isAdmin?: boolean } = {}) {
  const db = getDb();
  return {
    from(table: string) {
      return createQueryBuilder(table, ctx);
    },
    auth: {
      async getUser() {
        if (ctx.isAdmin) {
          return {
            data: { user: { id: 'demo-admin-id', email: 'admin@sangoc.vn', app_metadata: { role: 'admin' } } },
            error: null,
          };
        }
        return { data: { user: null }, error: { message: 'Unauthorized' } };
      },
    },
    async rpc(fnName: string, params: Record<string, unknown>) {
      if (fnName === 'create_order') {
        const token = ctx.token;
        const table = token ? db.tables.find((t) => t.token.toLowerCase() === token.toLowerCase()) : null;
        if (!table) return { data: null, error: { message: 'invalid table token' } };

        const rateLimit =
          typeof params.p_rate_limit === 'number' && params.p_rate_limit >= 1
            ? params.p_rate_limit
            : DEFAULT_MOCK_RATE_LIMIT;

        const oneMinAgo = Date.now() - 60_000;
        const recentCount = db.orders.filter(
          (o) => o.table_id === table.id && new Date(o.created_at).getTime() >= oneMinAgo
        ).length;
        if (recentCount >= rateLimit) {
          return {
            data: null,
            error: { message: `order rate limit exceeded (${rateLimit} orders/minute)` },
          };
        }

        const items = (params.p_items ?? []) as {
          menuItemId: string;
          quantity: number;
          selectedOptionIds?: string[];
          note?: string;
        }[];
        if (!Array.isArray(items) || items.length === 0) {
          return { data: null, error: { message: 'items must be a non-empty array' } };
        }

        let runningTotal = 0;
        const orderItems: OrderRecord['order_items'] = [];

        for (const item of items) {
          const dish = db.menu_items.find((m) => m.id === item.menuItemId && m.is_available);
          if (!dish) {
            return { data: null, error: { message: 'menu item is unavailable or does not exist' } };
          }
          const optIds = Array.isArray(item.selectedOptionIds) ? item.selectedOptionIds : [];
          const matchedOpts = db.item_options.filter(
            (o) => o.menu_item_id === dish.id && optIds.includes(o.id)
          );
          if (matchedOpts.length !== optIds.length) {
            return { data: null, error: { message: 'invalid option for menu item' } };
          }
          const extra = matchedOpts.reduce((s, o) => s + o.price_delta, 0);
          const lineTotal = (dish.price + extra) * item.quantity;
          runningTotal += lineTotal;

          orderItems.push({
            id: crypto.randomUUID(),
            menu_item_id: dish.id,
            quantity: item.quantity,
            selected_options: matchedOpts.map((o) => ({
              id: o.id,
              name: o.name,
              optionGroup: o.option_group,
              priceDelta: o.price_delta,
            })),
            note: item.note ?? '',
            unit_price: dish.price,
            options_price: extra,
            line_total: lineTotal,
          });
        }

        const now = new Date().toISOString();
        const created: OrderRecord = {
          id: crypto.randomUUID(),
          table_id: table.id,
          status: 'new',
          total_amount: runningTotal,
          created_at: now,
          updated_at: now,
          order_items: orderItems,
        };
        db.orders.unshift(created);
        return { data: created, error: null };
      }

      if (fnName === 'rotate_table_token') {
        const targetId = String(params.target_table_id ?? '');
        const table = db.tables.find((t) => t.id === targetId);
        if (!table) return { data: null, error: { message: 'table not found' } };
        table.token = crypto.randomUUID();
        return { data: { ...table }, error: null };
      }

      return { data: null, error: { message: `Unknown RPC: ${fnName}` } };
    },
  };
}
