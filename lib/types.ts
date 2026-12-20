export type OrderStatus = 'new' | 'preparing' | 'served' | 'paid' | 'cancelled';

export type SaleUnit = 'portion' | 'weight';

export type OptionGroup = 'spice' | 'sauce' | 'preparation';

export type TableRequestType = 'call_staff' | 'request_payment';
export type TableRequestStatus = 'open' | 'done';

export interface TableInfo {
  id?: string;
  table_number: number;
  token?: string;
  is_open?: boolean;
  session_id?: string | null;
  opened_at?: string | null;
  ordering_enabled?: boolean;
}

export interface AdminTable {
  id: string;
  table_number: number;
  token: string;
}

export interface AdminTableWithQr extends AdminTable {
  url: string;
  is_open?: boolean;
  session_id?: string | null;
  opened_at?: string | null;
}

export interface AdminCategory {
  id: string;
  name: string;
  sort_order: number;
}

export interface ItemOption {
  id: string;
  menu_item_id?: string;
  name: string;
  option_group: OptionGroup;
  price_delta: number;
}

export interface MenuItem {
  id: string;
  category_id?: string;
  name: string;
  description: string;
  price: number;
  sale_unit?: SaleUnit;
  price_per_kg?: number | null;
  min_weight_g?: number;
  step_g?: number;
  image_url: string | null;
  is_available: boolean;
  created_at?: string;
  item_options: ItemOption[];
}

export interface CategoryWithItems {
  id: string;
  name: string;
  sort_order: number;
  menu_items: MenuItem[];
}

export interface SelectedOption {
  id?: string;
  name: string;
  option_group?: OptionGroup;
  optionGroup?: OptionGroup;
  price_delta?: number;
  priceDelta?: number;
}

export interface CartItem {
  cartKey: string;
  menuItem: MenuItem;
  quantity: number;
  /** Weight in integer grams when menuItem.sale_unit === 'weight' */
  weightG?: number;
  /** Real DB item_option UUIDs sent in POST /api/orders -> selectedOptionIds */
  selectedOptionIds: string[];
  /** Display options (including fallback spice preference if item has no DB spice option) */
  selectedOptions: SelectedOption[];
  note: string;
  /** For portion items: unit price incl. options. For weight items: estimated line total. */
  unitPrice: number;
  /** Fixed option fees per line */
  optionsPrice?: number;
}

export interface OrderItemRecord {
  id?: string;
  menu_item_id?: string;
  quantity: number;
  weight_g?: number | null;
  ordered_weight_g?: number | null;
  actual_weight_g?: number | null;
  is_estimated?: boolean;
  selected_options: SelectedOption[];
  note: string;
  unit_price?: number | null;
  options_price?: number | null;
  line_total?: number | null;
  menu_items?: { name: string; sale_unit?: SaleUnit } | null;
}

export interface OrderRecord {
  id: string;
  session_id?: string | null;
  table_id?: string;
  status: OrderStatus;
  cancel_reason?: string;
  total_amount?: number | null;
  is_estimated?: boolean;
  created_at: string;
  updated_at: string;
  tables?: { table_number: number } | null;
  order_items: OrderItemRecord[];
}

export interface TableBillRecord {
  table_number: number;
  is_open: boolean;
  session_id: string | null;
  opened_at: string | null;
  orders: OrderRecord[];
  grand_total: number;
  is_estimated?: boolean;
}

export interface ShopSettings {
  ordering_enabled: boolean;
  updated_at?: string | null;
}

export interface DailyReport {
  date: string;
  timezone: string;
  total_revenue: number;
  paid_order_count: number;
  total_order_count: number;
  cancelled_order_count: number;
  top_items: Array<{
    menu_item_id: string;
    name: string;
    sale_unit?: SaleUnit;
    quantity: number;
    total_weight_g?: number;
    total_weight_kg?: number;
    revenue: number;
  }>;
  hourly_revenue: Array<{
    hour: number;
    revenue: number;
    order_count: number;
  }>;
}

export interface TableRequestRecord {
  id: string;
  table_id: string;
  type: TableRequestType;
  note?: string;
  status: TableRequestStatus;
  created_at: string;
  completed_at?: string | null;
  tables?: { table_number: number } | null;
}

export interface ServiceRequestItem {
  id: string;
  type: TableRequestType;
  label: string;
  note?: string;
  createdAt: string;
}
