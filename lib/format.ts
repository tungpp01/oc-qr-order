import type { MenuItem, OptionGroup, OrderStatus, SelectedOption } from './types';

export function formatVND(amount: number): string {
  return new Intl.NumberFormat('vi-VN').format(Math.max(0, Math.round(amount))) + 'đ';
}

export function calcWeightLineTotal(pricePerKg: number, weightG: number, optionsPrice = 0): number {
  return Math.round((pricePerKg * weightG) / 1_000_000) * 1000 + optionsPrice;
}

export function formatLang(grams: number): string {
  const lang = grams / 100;
  const formatted = Number.isInteger(lang) ? String(lang) : lang.toFixed(1).replace(/\.0$/, '');
  return `${formatted} lạng`;
}

export function formatWeightDisplay(grams: number): string {
  if (grams >= 1000) {
    const kg = (grams / 1000).toFixed(2).replace(/\.?0+$/, '');
    return `${kg} kg (${grams}g)`;
  }
  return `${formatLang(grams)} (${grams}g)`;
}

export function formatWeightDiff(orderedG: number, actualG: number): string {
  const diff = actualG - orderedG;
  if (diff === 0) return 'Đúng lượng gọi (0g)';
  const sign = diff > 0 ? '+' : '';
  const langDiff = (diff / 100).toFixed(1).replace(/\.0$/, '');
  return `${sign}${diff}g (${sign}${langDiff} lạng)`;
}

export function isValidUuid(value: string): boolean {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value);
}

export function formatTime(isoString: string): string {
  try {
    const d = new Date(isoString);
    return d.toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' });
  } catch {
    return '';
  }
}

export function formatElapsedMinutes(isoString: string): string {
  try {
    const diffMs = Date.now() - new Date(isoString).getTime();
    const mins = Math.max(0, Math.floor(diffMs / 60_000));
    if (mins < 1) return 'Vừa xong';
    if (mins < 60) return `${mins} phút trước`;
    const hours = Math.floor(mins / 60);
    return `${hours} giờ ${mins % 60} phút trước`;
  } catch {
    return '';
  }
}

export function getDishImage(item: Pick<MenuItem, 'name' | 'image_url'>): string {
  if (item.image_url && item.image_url.trim().length > 0) {
    return item.image_url;
  }
  const n = item.name.toLowerCase();
  if (n.includes('ốc hương')) return '/images/oc-huong.jpg';
  if (n.includes('nghêu') || n.includes('hấp')) return '/images/ngheu-hap.jpg';
  if (n.includes('nướng') || n.includes('sò điệp') || n.includes('hàu')) return '/images/hau-nuong.jpg';
  if (n.includes('rau muống') || n.includes('bánh mì') || n.includes('mì') || n.includes('đậu bắp')) {
    return '/images/mi-xao.jpg';
  }
  if (n.includes('bia') || n.includes('nước') || n.includes('trà')) return '/images/bia-nuoc.jpg';
  return '/images/oc-xao-me.jpg';
}

export const OPTION_GROUP_LABELS: Record<OptionGroup, string> = {
  spice: 'Độ cay',
  preparation: 'Cách chế biến',
  sauce: 'Loại sốt',
};

export const DEFAULT_SPICE_OPTIONS: SelectedOption[] = [
  { name: 'Không cay', option_group: 'spice', price_delta: 0 },
  { name: 'Ít cay', option_group: 'spice', price_delta: 0 },
  { name: 'Cay vừa', option_group: 'spice', price_delta: 0 },
  { name: 'Cay nhiều', option_group: 'spice', price_delta: 0 },
];

export const ORDER_STATUS_META: Record<
  OrderStatus,
  { label: string; description: string; badgeClass: string; stepIndex: number }
> = {
  new: {
    label: 'Đã nhận đơn',
    description: 'Quán đã nhận món và chuẩn bị chuyển bếp',
    badgeClass: 'bg-amber-100 text-amber-900 border-amber-200',
    stepIndex: 0,
  },
  preparing: {
    label: 'Bếp đang làm',
    description: 'Đầu bếp đang chế biến nóng hổi',
    badgeClass: 'bg-brand-100 text-brand-800 border-brand-200',
    stepIndex: 1,
  },
  served: {
    label: 'Đã lên món',
    description: 'Món đã được mang ra bàn, chúc quý khách ngon miệng!',
    badgeClass: 'bg-herb-100 text-herb-700 border-teal-200',
    stepIndex: 2,
  },
  paid: {
    label: 'Đã thanh toán',
    description: 'Cảm ơn quý khách đã ghé quán!',
    badgeClass: 'bg-stone-200 text-stone-700 border-stone-300',
    stepIndex: 3,
  },
  cancelled: {
    label: 'Đã hủy',
    description: 'Đơn này đã được hủy',
    badgeClass: 'bg-red-100 text-red-800 border-red-200',
    stepIndex: -1,
  },
};

export const VALID_NEXT_ORDER_STATUSES: Record<OrderStatus, OrderStatus[]> = {
  new: ['preparing', 'cancelled'],
  preparing: ['served', 'cancelled'],
  served: ['paid'],
  paid: [],
  cancelled: [],
};

export function mapApiErrorToVietnamese(status: number, rawMessage?: string): string {
  const cleanRaw = (rawMessage ?? '').trim();
  const msg = cleanRaw.toLowerCase();

  if (status === 503 || msg.includes('temporarily disabled')) {
    return 'Quán đang tạm ngừng nhận order mới. Vui lòng thử lại sau ít phút hoặc gọi nhân viên.';
  }
  if (status === 409 && msg.includes('session is not open')) {
    return 'Bàn chưa được mở. Vui lòng bấm "Gọi nhân viên" để mở bàn trước khi đặt món.';
  }
  if (status === 409 && msg.includes('only new orders')) {
    return 'Đơn đã được bếp tiếp nhận nên không thể tự hủy. Vui lòng gọi nhân viên hỗ trợ.';
  }
  if (status === 409 && msg.includes('not weighed')) {
    return 'Không thể thanh toán vì còn món bán theo cân chưa nhập khối lượng thực tế.';
  }
  if (status === 409 && msg.includes('paid or cancelled')) {
    return 'Không thể cập nhật cân nặng cho đơn đã thanh toán hoặc đã hủy.';
  }
  if (msg.includes('weight_g must be')) {
    return `Khối lượng đặt không hợp lệ: ${cleanRaw}`;
  }
  if (status === 409 && msg.includes('open orders')) {
    return 'Bàn vẫn còn đơn chưa thanh toán/hủy. Vui lòng thanh toán hết hoặc ép đóng bàn kèm lý do.';
  }
  if (msg.includes('cancel_reason')) {
    return 'Vui lòng nhập lý do hủy đơn.';
  }
  if (status === 429 || msg.includes('rate limit')) {
    return cleanRaw
      ? `Vượt giới hạn gửi đơn từ máy chủ: ${cleanRaw}. Vui lòng đợi một lát rồi thử lại.`
      : 'Bạn đang gửi đơn quá nhanh. Vui lòng đợi một lát rồi thử lại.';
  }
  if (status === 401 && (msg.includes('admin') || msg.includes('unauthorized') || msg.includes('jwt'))) {
    return 'Phiên đăng nhập quản trị không hợp lệ hoặc đã hết hạn. Vui lòng đăng nhập lại.';
  }
  if (status === 401 || msg.includes('invalid table token') || msg.includes('missing table token')) {
    return 'Mã QR / token bàn không hợp lệ hoặc đã được xoay mới. Vui lòng quét lại mã QR đặt trên bàn.';
  }
  if (msg.includes('unavailable') || msg.includes('does not exist')) {
    return 'Có món trong giỏ hiện đã tạm hết hàng hoặc không còn bán. Vui lòng tải lại thực đơn và bỏ món hết hàng.';
  }
  if (msg.includes('invalid option')) {
    return 'Tùy chọn của món ăn đã thay đổi hoặc không hợp lệ. Vui lòng xóa món đó và chọn lại.';
  }
  if (status === 403) {
    return 'Bạn không có quyền thực hiện thao tác này.';
  }
  if (status === 404) {
    return cleanRaw || 'Không tìm thấy dữ liệu yêu cầu.';
  }
  return cleanRaw || 'Có lỗi xảy ra khi kết nối máy chủ. Vui lòng thử lại.';
}
