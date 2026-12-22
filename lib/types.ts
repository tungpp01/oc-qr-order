export type OrderStatus = 'new' | 'preparing' | 'served' | 'paid' | 'cancelled';

export type OptionGroup = 'spice' | 'sauce' | 'preparation';

export type TableRequestType = 'call_staff' | 'request_payment';
export type TableRequestStatus = 'open' | 'done';

export type SessionStatus = 'pending' | 'active' | 'closed';

export interface TableInfo {
  id?: string;
  table_number: number;
  token?: string;
  is_open?: boolean;
  session_status?: SessionStatus;
  session_id?: string | null;
  opened_at?: string | null;
  ordering_enabled?: boolean;
  auto_open_enabled?: boolean;
  pending_max_items?: number;
  session_idle_hours?: number;
}

export interface AdminTable {
  id: string;
  table_number: number;
  token: string;
}

export interface AdminTableWithQr extends AdminTable {
  url: string;
  is_open?: boolean;
  session_status?: SessionStatus;
  session_id?: string | null;
  opened_at?: string | null;
  open_bill_id?: string | null;
  open_bill_code?: string | null;
  open_bill_total?: number | null;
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
  /** Real DB item_option UUIDs sent in POST /api/orders -> selectedOptionIds */
  selectedOptionIds: string[];
  /** Display options (including fallback spice preference if item has no DB spice option) */
  selectedOptions: SelectedOption[];
  note: string;
  unitPrice: number;
}

export interface OrderItemRecord {
  id?: string;
  menu_item_id?: string;
  quantity: number;
  selected_options: SelectedOption[];
  note: string;
  unit_price?: number | null;
  options_price?: number | null;
  line_total?: number | null;
  menu_items?: { name: string } | null;
}

export interface OrderRecord {
  id: string;
  session_id?: string | null;
  session_status?: SessionStatus | null;
  is_new_table?: boolean;
  table_id?: string;
  status: OrderStatus;
  cancel_reason?: string;
  total_amount?: number | null;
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
}

export interface ShopSettings {
  ordering_enabled: boolean;
  service_fee_percent?: number;
  auto_open_enabled?: boolean;
  pending_max_items?: number;
  session_idle_hours?: number;
  bank_bin?: string;
  bank_name?: string;
  bank_account_number?: string;
  bank_account_name?: string;
  transfer_prefix?: string;
  updated_at?: string | null;
}

export type BillStatus = 'open' | 'paid' | 'void';
export type PaidMethod = 'cash' | 'transfer';

export interface BillItemSnapshot {
  order_item_id?: string;
  menu_item_id?: string;
  name: string;
  quantity: number;
  selected_options?: SelectedOption[];
  note?: string;
  unit_price: number;
  options_price: number;
  line_total: number;
}

export interface VietQrInfo {
  payload: string;
  bank_bin: string;
  bank_name: string;
  bank_account_number: string;
  bank_account_name: string;
  amount: number;
  transfer_content: string;
}

export interface BillRecord {
  id: string;
  session_id: string;
  table_id: string;
  table_number?: number;
  bill_date: string;
  bill_seq?: number;
  bill_code: string;
  items_snapshot: BillItemSnapshot[];
  subtotal: number;
  discount_amount: number;
  discount_reason: string;
  service_fee_percent: number;
  service_fee_amount: number;
  total: number;
  status: BillStatus;
  paid_method: PaidMethod | null;
  void_reason?: string;
  force_reason?: string;
  created_at: string;
  paid_at?: string | null;
  voided_at?: string | null;
  tables?: { table_number: number } | null;
  vietqr?: VietQrInfo | null;
}

export interface CurrentGuestBillResponse {
  table_number: number;
  bill: BillRecord | null;
  vietqr: VietQrInfo | null;
}

export interface BillPrintData {
  shop_name: string;
  bill_id: string;
  session_id: string;
  table_number: number;
  bill_code: string;
  bill_date: string;
  status: BillStatus;
  paid_method: PaidMethod | null;
  void_reason: string;
  created_at: string;
  paid_at: string | null;
  items: BillItemSnapshot[];
  subtotal: number;
  discount_amount: number;
  discount_reason: string;
  service_fee_percent: number;
  service_fee_amount: number;
  total: number;
  vietqr: VietQrInfo | null;
}

export interface DailyReport {
  date: string;
  timezone: string;
  total_revenue: number;
  cash_revenue?: number;
  transfer_revenue?: number;
  paid_bill_count?: number;
  cash_bill_count?: number;
  transfer_bill_count?: number;
  paid_order_count: number;
  total_order_count: number;
  cancelled_order_count: number;
  top_items: Array<{
    menu_item_id: string;
    name: string;
    quantity: number;
    revenue: number;
  }>;
  hourly_revenue: Array<{
    hour: number;
    revenue: number;
    order_count: number;
    bill_count?: number;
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
