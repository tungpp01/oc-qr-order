export type OrderStatus = 'new' | 'preparing' | 'served' | 'paid' | 'cancelled';

export type OptionGroup = 'spice' | 'sauce' | 'preparation';

export type TableRequestType = 'call_staff' | 'request_payment';
export type TableRequestStatus = 'open' | 'done';

export interface TableInfo {
  id?: string;
  table_number: number;
  token?: string;
}

export interface AdminTable {
  id: string;
  table_number: number;
  token: string;
}

export interface AdminTableWithQr extends AdminTable {
  url: string;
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
  table_id?: string;
  status: OrderStatus;
  total_amount?: number | null;
  created_at: string;
  updated_at: string;
  tables?: { table_number: number } | null;
  order_items: OrderItemRecord[];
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
