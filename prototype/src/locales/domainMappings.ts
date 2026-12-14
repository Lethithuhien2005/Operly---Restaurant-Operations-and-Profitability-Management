/**
 * Operly Centralized Domain & Dynamic Data Bilingual Mappings (EN <-> VI)
 *
 * Translates canonical backend/database enum values, categories, dishes,
 * inventory items, permissions, audit actions, and known API narratives
 * purely at the presentation layer without altering backend IDs, enum values,
 * API payloads, or financial calculations.
 */

export type SupportedLanguage = 'en' | 'vi';

export interface BilingualLabel {
  en: string;
  vi: string;
}

export type TranslationDomain =
  | 'role'
  | 'department'
  | 'reservationStatus'
  | 'sessionStatus'
  | 'tableStatus'
  | 'depositStatus'
  | 'orderStatus'
  | 'orderItemStatus'
  | 'stockMovementType'
  | 'billStatus'
  | 'paymentMethod'
  | 'paymentStatus'
  | 'attendanceStatus'
  | 'leaveStatus'
  | 'forecastType'
  | 'recommendationType'
  | 'recommendationPriority'
  | 'recommendationStatus'
  | 'anomalyType'
  | 'anomalySeverity'
  | 'anomalyStatus'
  | 'costingStatus'
  | 'costingMethod'
  | 'pricingMethod'
  | 'costSource'
  | 'matrixClass'
  | 'comparisonStatus'
  | 'demandLevel'
  | 'stockStatus'
  | 'riskLevel'
  | 'accountStatus'
  | 'dutyStatus'
  | 'approvalStatus'
  | 'approvalType'
  | 'approvalCategory'
  | 'auditAction'
  | 'tier'
  | 'shift'
  | 'station'
  | 'unit'
  | 'category'
  | 'modifier';

export interface UnknownFallbackOptions {
  /**
   * 'localized' (default): returns an appropriate localized fallback label in the
   * active language so raw English/Vietnamese text never leaks silently into the UI,
   * while recording the raw value in diagnostics.
   * 'annotated': returns localized label with raw value ONLY for explicit diagnostics.
   */
  mode?: 'localized' | 'annotated';
  emptyPlaceholder?: string;
}

export interface UnmappedRecord {
  domain: string;
  rawValue: string;
  recordedAt: string;
}

// ---------------------------------------------------------------------------
// Unmapped Value Diagnostics Registry (keeps raw values out of UI text)
// ---------------------------------------------------------------------------
const runtimeUnmappedRegistry = new Map<string, UnmappedRecord>();

export function recordUnmappedValue(domain: string, rawValue: string): void {
  if (!rawValue) return;
  const key = `${domain}:${rawValue}`;
  if (!runtimeUnmappedRegistry.has(key)) {
    runtimeUnmappedRegistry.set(key, {
      domain,
      rawValue,
      recordedAt: new Date().toISOString(),
    });
  }
}

export function getUnmappedValues(): string[] {
  return Array.from(runtimeUnmappedRegistry.keys()).sort();
}

export function getUnmappedRecords(): UnmappedRecord[] {
  return Array.from(runtimeUnmappedRegistry.values()).sort((a, b) =>
    `${a.domain}:${a.rawValue}`.localeCompare(`${b.domain}:${b.rawValue}`)
  );
}

export function clearUnmappedValues(): void {
  runtimeUnmappedRegistry.clear();
}

/**
 * Known gaps / categories of arbitrary free-text that cannot be exhaustively pre-mapped
 * (e.g., user-entered order notes, custom staff review notes, dynamic runtime server messages).
 */
export const KNOWN_UNMAPPED_DATA_GAPS = [
  'User-generated reservation specialRequest free-text beyond seeded samples',
  'User-generated kitchen order item notes / rejection reasons entered at runtime',
  'User-generated refund reasons and leave request reasons beyond seeded records',
  'Runtime AuditLog JSON newValues payloads (keys/technical identifiers preserved)',
  'Arbitrary new menu items or inventory items created dynamically via Admin/Manager forms',
] as const;

// ---------------------------------------------------------------------------
// Fallback Labels (Raw Database Value Preserved When Unmapped)
// ---------------------------------------------------------------------------
const DOMAIN_FALLBACK_LABELS: Record<string, BilingualLabel> = {
  role: { en: 'Unspecified role', vi: 'Vai trò chưa xác định' },
  department: { en: 'Unspecified department', vi: 'Bộ phận chưa xác định' },
  status: { en: 'Unspecified status', vi: 'Trạng thái chưa xác định' },
  paymentMethod: { en: 'Unspecified payment method', vi: 'Phương thức thanh toán chưa xác định' },
  category: { en: 'Unspecified category', vi: 'Danh mục chưa xác định' },
  unit: { en: 'Unspecified unit', vi: 'Đơn vị chưa xác định' },
  station: { en: 'Unspecified kitchen station', vi: 'Khu bếp chưa xác định' },
  'permission.name': { en: 'System permission', vi: 'Quyền hệ thống' },
  auditAction: { en: 'System action', vi: 'Thao tác hệ thống' },
  area: { en: 'Unspecified area / table', vi: 'Khu vực / Bàn chưa xác định' },
  apiError: {
    en: 'An error occurred while processing the request.',
    vi: 'Đã xảy ra lỗi trong quá trình xử lý yêu cầu.',
  },
};

function getLocalizedFallbackLabel(domain: string, lang: SupportedLanguage, rawValue?: string): string {
  if (rawValue && rawValue.trim()) {
    return rawValue.trim();
  }
  const exact = DOMAIN_FALLBACK_LABELS[domain];
  if (exact) return exact[lang];
  if (domain.endsWith('Status') || domain === 'status') {
    return DOMAIN_FALLBACK_LABELS.status[lang];
  }
  return '';
}

// ---------------------------------------------------------------------------
// Canonical Lookup Helpers
// ---------------------------------------------------------------------------
function normalizeLookupKey(value: string): string {
  return value.trim().replace(/\s+/g, ' ');
}

function findInDictionary(
  dict: Record<string, BilingualLabel>,
  rawValue: string
): BilingualLabel | undefined {
  if (rawValue in dict) return dict[rawValue];
  const trimmed = normalizeLookupKey(rawValue);
  if (trimmed in dict) return dict[trimmed];

  const upper = trimmed.toUpperCase();
  for (const [key, entry] of Object.entries(dict)) {
    if (key.toUpperCase() === upper) {
      return entry;
    }
  }
  return undefined;
}

export function applyUnknownFallback(
  domain: string,
  rawValue: string | null | undefined,
  lang: SupportedLanguage,
  options: UnknownFallbackOptions = {}
): string {
  const placeholder = options.emptyPlaceholder ?? '—';
  if (rawValue === null || rawValue === undefined) return placeholder;
  const trimmed = String(rawValue).trim();
  if (!trimmed) return placeholder;

  recordUnmappedValue(domain, trimmed);

  const label = getLocalizedFallbackLabel(domain, lang, trimmed);
  if (options.mode === 'annotated') {
    return `${label} (${trimmed})`;
  }
  return label;
}

// ---------------------------------------------------------------------------
// 1. Roles & Departments
// ---------------------------------------------------------------------------
export const ROLE_MAPPINGS: Record<string, BilingualLabel> = {
  ADMIN: { en: 'Admin', vi: 'Quản trị viên' },
  MANAGER: { en: 'Manager', vi: 'Quản lý' },
  CASHIER: { en: 'Cashier', vi: 'Thu ngân' },
  CHEF: { en: 'Chef', vi: 'Đầu bếp' },
  WAITER: { en: 'Waiter', vi: 'Nhân viên phục vụ' },
  CUSTOMER: { en: 'Customer', vi: 'Khách hàng' },
  KITCHEN: { en: 'Kitchen', vi: 'Bếp' },
  'Head Chef': { en: 'Head Chef', vi: 'Bếp trưởng' },
  'Line Cook (Grill)': { en: 'Line Cook (Grill)', vi: 'Đầu bếp nướng' },
  Bartender: { en: 'Bartender', vi: 'Nhân viên pha chế' },
  'Busser / Runner': { en: 'Busser / Runner', vi: 'Nhân viên tiếp thực & dọn bàn' },
  'Host / Reception': { en: 'Host / Reception', vi: 'Lễ tân đón khách' },
  'Prep Cook': { en: 'Prep Cook', vi: 'Phụ bếp sơ chế' },
  'Waiter Staff': { en: 'Waiter Staff', vi: 'Nhân viên phục vụ' },
  'System Administrator': { en: 'System Administrator', vi: 'Quản trị hệ thống' },
  'Restaurant Manager': { en: 'Restaurant Manager', vi: 'Quản lý nhà hàng' },
  System: { en: 'System', vi: 'Hệ thống' },
};

export const DEPARTMENT_MAPPINGS: Record<string, BilingualLabel> = {
  FOH: { en: 'Front of House (FOH)', vi: 'Khu vực phục vụ (FOH)' },
  BOH: { en: 'Back of House (BOH)', vi: 'Khu vực bếp (BOH)' },
};

// ---------------------------------------------------------------------------
// 2. Prisma Enums & Operational Statuses
// ---------------------------------------------------------------------------
export const RESERVATION_STATUS_MAPPINGS: Record<string, BilingualLabel> = {
  PENDING: { en: 'Pending', vi: 'Đang chờ' },
  CONFIRMED: { en: 'Confirmed', vi: 'Đã xác nhận' },
  COMPLETED: { en: 'Completed', vi: 'Hoàn thành' },
  CANCELLED: { en: 'Cancelled', vi: 'Đã hủy' },
};

export const SESSION_STATUS_MAPPINGS: Record<string, BilingualLabel> = {
  OPEN: { en: 'Open', vi: 'Đang mở' },
  PAYING: { en: 'Paying', vi: 'Đang thanh toán' },
  CLOSED: { en: 'Closed', vi: 'Đã đóng' },
  CANCELLED: { en: 'Cancelled', vi: 'Đã hủy' },
};

export const TABLE_STATUS_MAPPINGS: Record<string, BilingualLabel> = {
  AVAILABLE: { en: 'Available', vi: 'Có sẵn' },
  OCCUPIED: { en: 'Occupied', vi: 'Đang sử dụng' },
  RESERVED: { en: 'Reserved', vi: 'Đã đặt trước' },
  CLEANING: { en: 'Cleaning', vi: 'Đang dọn dẹp' },
};

export const DEPOSIT_STATUS_MAPPINGS: Record<string, BilingualLabel> = {
  PENDING: { en: 'Pending', vi: 'Đang chờ' },
  PAID: { en: 'Paid', vi: 'Đã thanh toán' },
  REFUNDED: { en: 'Refunded', vi: 'Đã hoàn tiền' },
};

export const ORDER_STATUS_MAPPINGS: Record<string, BilingualLabel> = {
  CREATED: { en: 'Created', vi: 'Đã tạo' },
  CONFIRMED: { en: 'Confirmed', vi: 'Đã xác nhận' },
  IN_PROGRESS: { en: 'In Progress', vi: 'Đang xử lý' },
  SERVED: { en: 'Served', vi: 'Đã phục vụ' },
  COMPLETED: { en: 'Completed', vi: 'Hoàn thành' },
  CANCELLED: { en: 'Cancelled', vi: 'Đã hủy' },
};

export const ORDER_ITEM_STATUS_MAPPINGS: Record<string, BilingualLabel> = {
  PENDING: { en: 'Pending', vi: 'Đang chờ' },
  COOKING: { en: 'Cooking', vi: 'Đang chế biến' },
  READY: { en: 'Ready', vi: 'Sẵn sàng' },
  SERVED: { en: 'Served', vi: 'Đã phục vụ' },
  REJECTED: { en: 'Rejected', vi: 'Đã từ chối' },
  SPOILED: { en: 'Spoiled', vi: 'Hao hụt / Hỏng' },
};

export const STOCK_MOVEMENT_TYPE_MAPPINGS: Record<string, BilingualLabel> = {
  IN_RECEIPT: { en: 'Stock In (Receipt)', vi: 'Nhập kho theo phiếu' },
  OUT_COOKING: { en: 'Stock Out (Cooking)', vi: 'Xuất kho chế biến' },
  WASTE_SPOILED: { en: 'Waste / Spoilage', vi: 'Hao hụt / Hư hỏng' },
  ADJUSTMENT: { en: 'Inventory Adjustment', vi: 'Điều chỉnh kiểm kê' },
};

export const BILL_STATUS_MAPPINGS: Record<string, BilingualLabel> = {
  UNPAID: { en: 'Unpaid', vi: 'Chưa thanh toán' },
  PARTIALLY_PAID: { en: 'Partially Paid', vi: 'Thanh toán một phần' },
  PAID: { en: 'Paid', vi: 'Đã thanh toán' },
  VOIDED: { en: 'Voided', vi: 'Đã hủy hóa đơn' },
};

export const PAYMENT_METHOD_MAPPINGS: Record<string, BilingualLabel> = {
  CASH: { en: 'Cash', vi: 'Tiền mặt' },
  BANK_TRANSFER: { en: 'Bank Transfer', vi: 'Chuyển khoản ngân hàng' },
  VNPAY: { en: 'VNPay', vi: 'VNPay' },
  MOMO: { en: 'MoMo E-Wallet', vi: 'Ví MoMo' },
  'Card / POS': { en: 'Card / POS', vi: 'Thẻ / Máy POS' },
  Card: { en: 'Card', vi: 'Thẻ ngân hàng' },
  'Credit / Debit Card': { en: 'Credit / Debit Card', vi: 'Thẻ tín dụng / Ghi nợ' },
  VietQR: { en: 'VietQR', vi: 'VietQR' },
  'e-Wallet': { en: 'E-Wallet', vi: 'Ví điện tử' },
};

export const PAYMENT_STATUS_MAPPINGS: Record<string, BilingualLabel> = {
  PENDING: { en: 'Pending', vi: 'Đang chờ' },
  SUCCESS: { en: 'Success', vi: 'Thành công' },
  FAILED: { en: 'Failed', vi: 'Thất bại' },
  REFUNDED: { en: 'Refunded', vi: 'Đã hoàn tiền' },
};

export const ATTENDANCE_STATUS_MAPPINGS: Record<string, BilingualLabel> = {
  ON_TIME: { en: 'On Time', vi: 'Đúng giờ' },
  LATE: { en: 'Late', vi: 'Đi muộn' },
  ABSENT: { en: 'Absent', vi: 'Vắng mặt' },
};

export const LEAVE_STATUS_MAPPINGS: Record<string, BilingualLabel> = {
  PENDING: { en: 'Pending', vi: 'Đang chờ' },
  APPROVED: { en: 'Approved', vi: 'Đã phê duyệt' },
  REJECTED: { en: 'Rejected', vi: 'Đã từ chối' },
  CANCELLED: { en: 'Cancelled', vi: 'Đã hủy' },
};

// ---------------------------------------------------------------------------
// 3. AI, Forecast, Profitability, Inventory & Anomaly Domains
// ---------------------------------------------------------------------------
export const FORECAST_TYPE_MAPPINGS: Record<string, BilingualLabel> = {
  REVENUE: { en: 'Revenue', vi: 'Doanh thu' },
  PROFIT: { en: 'Profit', vi: 'Lợi nhuận' },
  DEMAND: { en: 'Demand', vi: 'Nhu cầu' },
};

export const RECOMMENDATION_TYPE_MAPPINGS: Record<string, BilingualLabel> = {
  INVENTORY: { en: 'Inventory', vi: 'Tồn kho' },
  MENU: { en: 'Menu', vi: 'Thực đơn' },
  PRICING: { en: 'Pricing', vi: 'Định giá' },
  BUSINESS: { en: 'Business', vi: 'Kinh doanh' },
  STAFFING: { en: 'Staffing', vi: 'Nhân sự' },
  Procurement: { en: 'Procurement', vi: 'Thu mua nguyên liệu' },
  'Inventory Replenishment': { en: 'Inventory Replenishment', vi: 'Bổ sung tồn kho' },
  'Overstock Reduction': { en: 'Overstock Reduction', vi: 'Giảm tồn kho dư thừa' },
  'Menu Profitability Improvement': {
    en: 'Menu Profitability Improvement',
    vi: 'Cải thiện lợi nhuận thực đơn',
  },
  'Ingredient Purchasing': { en: 'Ingredient Purchasing', vi: 'Thu mua nguyên liệu' },
  'Demand-based Inventory Planning': {
    en: 'Demand-based Inventory Planning',
    vi: 'Hoạch định tồn kho theo nhu cầu',
  },
  'Business Performance Improvement': {
    en: 'Business Performance Improvement',
    vi: 'Cải thiện hiệu quả kinh doanh',
  },
};

export const PRIORITY_MAPPINGS: Record<string, BilingualLabel> = {
  LOW: { en: 'Low', vi: 'Thấp' },
  MEDIUM: { en: 'Medium', vi: 'Trung bình' },
  HIGH: { en: 'High', vi: 'Cao' },
  CRITICAL: { en: 'Critical', vi: 'Khẩn cấp' },
};

export const RECOMMENDATION_STATUS_MAPPINGS: Record<string, BilingualLabel> = {
  PENDING: { en: 'Pending', vi: 'Đang chờ' },
  ACCEPTED: { en: 'Accepted', vi: 'Đã tiếp nhận' },
  REJECTED: { en: 'Rejected', vi: 'Đã từ chối' },
  COMPLETED: { en: 'Completed', vi: 'Hoàn thành' },
  REVIEWED: { en: 'Reviewed', vi: 'Đã xem xét' },
  DISMISSED: { en: 'Dismissed', vi: 'Đã bỏ qua' },
};

export const ANOMALY_TYPE_MAPPINGS: Record<string, BilingualLabel> = {
  REVENUE: { en: 'Revenue', vi: 'Doanh thu' },
  INVENTORY: { en: 'Inventory', vi: 'Tồn kho' },
  CONSUMPTION: { en: 'Consumption', vi: 'Tiêu hao nguyên liệu' },
  PAYMENT: { en: 'Payment', vi: 'Thanh toán' },
  'Revenue Anomaly': { en: 'Revenue Anomaly', vi: 'Bất thường doanh thu' },
  'Unusual Ingredient Consumption': {
    en: 'Unusual Ingredient Consumption',
    vi: 'Tiêu hao nguyên liệu bất thường',
  },
  'Inventory Discrepancy': { en: 'Inventory Discrepancy', vi: 'Chênh lệch kiểm kê tồn kho' },
  'Cashier Discount Anomaly': {
    en: 'Cashier Discount Anomaly',
    vi: 'Bất thường chiết khấu thu ngân',
  },
  'Price vs Cost Anomaly': {
    en: 'Price vs Cost Anomaly',
    vi: 'Bất thường giá bán & giá vốn',
  },
};

export const ANOMALY_SEVERITY_MAPPINGS: Record<string, BilingualLabel> = {
  LOW: { en: 'Low', vi: 'Thấp' },
  MEDIUM: { en: 'Medium', vi: 'Trung bình' },
  HIGH: { en: 'High', vi: 'Cao' },
  CRITICAL: { en: 'Critical', vi: 'Nghiêm trọng' },
  INFO: { en: 'Info', vi: 'Thông tin' },
  WARNING: { en: 'Warning', vi: 'Cảnh báo' },
};

export const ANOMALY_STATUS_MAPPINGS: Record<string, BilingualLabel> = {
  OPEN: { en: 'Open', vi: 'Đang mở' },
  INVESTIGATING: { en: 'Investigating', vi: 'Đang điều tra' },
  RESOLVED: { en: 'Resolved', vi: 'Đã xử lý' },
  IGNORED: { en: 'Ignored', vi: 'Đã bỏ qua' },
  INVESTIGATED: { en: 'Investigated', vi: 'Đã kiểm tra' },
  'Open Action Required': { en: 'Open Action Required', vi: 'Cần xử lý ngay' },
  'Under Review': { en: 'Under Review', vi: 'Đang xem xét' },
  'Action Scheduled': { en: 'Action Scheduled', vi: 'Đã lên lịch xử lý' },
};

export const COSTING_STATUS_MAPPINGS: Record<string, BilingualLabel> = {
  COMPLETE: { en: 'Complete', vi: 'Đầy đủ' },
  MISSING_BOM: { en: 'Missing BOM', vi: 'Thiếu định mức nguyên liệu' },
  MISSING_LPP: { en: 'Missing Latest Purchase Price', vi: 'Thiếu giá nhập gần nhất' },
  PARTIAL_PRICING: { en: 'Partial Pricing', vi: 'Thiếu một phần giá nguyên liệu' },
};

export const COSTING_METHOD_MAPPINGS: Record<string, BilingualLabel> = {
  BOM_BASED: { en: 'BOM-Based Recipe Costing', vi: 'Tính giá vốn theo định mức công thức' },
};

export const PRICING_METHOD_MAPPINGS: Record<string, BilingualLabel> = {
  LATEST_PURCHASE_PRICE: { en: 'Latest Purchase Price (LPP)', vi: 'Giá nhập kho gần nhất' },
};

export const COST_SOURCE_MAPPINGS: Record<string, BilingualLabel> = {
  BOM_RECIPE: { en: 'BOM Recipe', vi: 'Công thức định mức' },
  MENU_COST_PRICE: { en: 'Menu Cost Price', vi: 'Giá vốn thực đơn' },
  ESTIMATED_35_PCT: { en: 'Estimated (35%)', vi: 'Ước tính (35%)' },
};

export const MATRIX_CLASS_MAPPINGS: Record<string, BilingualLabel> = {
  Star: { en: 'Star', vi: 'Ngôi sao' },
  Plowhorse: { en: 'Plowhorse', vi: 'Món chủ lực' },
  Puzzle: { en: 'Puzzle', vi: 'Món tiềm năng' },
  Underperformer: { en: 'Underperformer', vi: 'Kém hiệu quả' },
  Dog: { en: 'Underperformer', vi: 'Kém hiệu quả' },
  'No Sales': { en: 'No Sales', vi: 'Chưa phát sinh bán' },
};

export const COMPARISON_STATUS_MAPPINGS: Record<string, BilingualLabel> = {
  GROWTH: { en: 'Growth', vi: 'Tăng trưởng' },
  DECLINE: { en: 'Decline', vi: 'Suy giảm' },
  FLAT: { en: 'Flat', vi: 'Đi ngang' },
  NO_PREVIOUS_DATA: { en: 'No prior baseline', vi: 'Chưa có kỳ đối chiếu' },
};

export const DEMAND_LEVEL_MAPPINGS: Record<string, BilingualLabel> = {
  HIGH: { en: 'High Demand', vi: 'Nhu cầu cao' },
  MODERATE: { en: 'Moderate Demand', vi: 'Nhu cầu trung bình' },
  LOW: { en: 'Low Demand', vi: 'Nhu cầu thấp' },
  'High Demand': { en: 'High Demand', vi: 'Nhu cầu cao' },
  'Moderate Demand': { en: 'Moderate Demand', vi: 'Nhu cầu trung bình' },
  'Low Demand': { en: 'Low Demand', vi: 'Nhu cầu thấp' },
};

export const STOCK_STATUS_MAPPINGS: Record<string, BilingualLabel> = {
  LOW_STOCK: { en: 'Low Stock', vi: 'Sắp hết hàng' },
  'Low Stock': { en: 'Low Stock', vi: 'Sắp hết hàng' },
  'Critical Low': { en: 'Critical Low', vi: 'Thiếu hụt nghiêm trọng' },
  'Shortage Warning': { en: 'Shortage Warning', vi: 'Cảnh báo thiếu hàng' },
  'Replenish Required': { en: 'Replenish Required', vi: 'Cần bổ sung kho' },
  'Reorder Required': { en: 'Reorder Required', vi: 'Cần đặt hàng lại' },
  'Reorder Point Met': { en: 'Reorder Point Met', vi: 'Đạt điểm đặt hàng lại' },
  'Overstock Risk': { en: 'Overstock Risk', vi: 'Nguy cơ tồn kho dư' },
  Optimal: { en: 'Optimal', vi: 'Tối ưu' },
  Healthy: { en: 'Healthy', vi: 'Đủ hàng' },
  Available: { en: 'Available', vi: 'Còn hàng' },
  'Out of Stock': { en: 'Out of Stock', vi: 'Hết hàng' },
};

export const ACCOUNT_STATUS_MAPPINGS: Record<string, BilingualLabel> = {
  ACTIVE: { en: 'Active', vi: 'Hoạt động' },
  SUSPENDED: { en: 'Suspended', vi: 'Tạm khóa' },
  INACTIVE: { en: 'Inactive', vi: 'Ngừng hoạt động' },
};

export const DUTY_STATUS_MAPPINGS: Record<string, BilingualLabel> = {
  'On Duty': { en: 'On Duty', vi: 'Đang trong ca' },
  'On Break': { en: 'On Break', vi: 'Đang nghỉ giữa ca' },
  'Off Duty': { en: 'Off Duty', vi: 'Ngoài ca trực' },
};

export const APPROVAL_TYPE_MAPPINGS: Record<string, BilingualLabel> = {
  'Void Dish': { en: 'Void Dish', vi: 'Hủy món' },
  'Discount Override': { en: 'Discount Override', vi: 'Vượt hạn mức giảm giá' },
  'Urgent Procurement': { en: 'Urgent Procurement', vi: 'Nhập hàng khẩn cấp' },
  'Shift Swap': { en: 'Shift Swap', vi: 'Đổi ca làm việc' },
  'Inventory Write-off': { en: 'Inventory Write-off', vi: 'Xuất hủy hao hụt kho' },
};

export const APPROVAL_CATEGORY_MAPPINGS: Record<string, BilingualLabel> = {
  Billing: { en: 'Billing', vi: 'Hóa đơn & Thu ngân' },
  Policy: { en: 'Policy', vi: 'Chính sách' },
  Inventory: { en: 'Inventory', vi: 'Kho nguyên liệu' },
  Staffing: { en: 'Staffing', vi: 'Nhân sự' },
};

// ---------------------------------------------------------------------------
// 4. Audit Actions & RBAC Permissions
// ---------------------------------------------------------------------------
export const AUDIT_ACTION_MAPPINGS: Record<string, BilingualLabel> = {
  USER_CREATED: { en: 'User Created', vi: 'Tạo tài khoản' },
  USER_UPDATED: { en: 'User Updated', vi: 'Cập nhật tài khoản' },
  USER_SUSPENDED: { en: 'User Suspended', vi: 'Tạm khóa tài khoản' },
  USER_ACTIVATED: { en: 'User Activated', vi: 'Kích hoạt tài khoản' },
  ROLE_PERMISSIONS_UPDATED: { en: 'Role Permissions Updated', vi: 'Cập nhật phân quyền' },
  SYSTEM_CONFIG_UPDATED: { en: 'System Config Updated', vi: 'Cập nhật cấu hình hệ thống' },
  BILL_VOID: { en: 'Bill Voided', vi: 'Hủy hóa đơn / món' },
  MENU_86_TOGGLE: { en: 'Menu 86 Toggled', vi: 'Bật/Tắt trạng thái hết món' },
  LOGIN: { en: 'User Login', vi: 'Đăng nhập' },
  LOGOUT: { en: 'User Logout', vi: 'Đăng xuất' },
};

export const PERMISSION_MAPPINGS: Record<string, { name: BilingualLabel; description: BilingualLabel }> = {
  STAFF_VIEW: {
    name: { en: 'View Staff', vi: 'Xem danh sách nhân viên' },
    description: {
      en: 'View staff members list and schedules',
      vi: 'Xem danh sách nhân viên và lịch phân ca',
    },
  },
  STAFF_MANAGE: {
    name: { en: 'Manage Staff', vi: 'Quản lý nhân viên' },
    description: {
      en: 'Create, update, and manage staff accounts',
      vi: 'Tạo mới, cập nhật và quản lý tài khoản nhân viên',
    },
  },
  TABLE_VIEW: {
    name: { en: 'View Tables', vi: 'Xem sơ đồ bàn' },
    description: {
      en: 'View restaurant floor layout and table statuses',
      vi: 'Xem bố cục khu vực bàn và trạng thái phục vụ',
    },
  },
  TABLE_MANAGE: {
    name: { en: 'Manage Tables', vi: 'Quản lý bàn ăn' },
    description: {
      en: 'Create and configure dining tables',
      vi: 'Tạo và cấu hình thông tin bàn ăn',
    },
  },
  TABLE_STATUS_UPDATE: {
    name: { en: 'Update Table Status', vi: 'Cập nhật trạng thái bàn' },
    description: {
      en: 'Change table availability status',
      vi: 'Thay đổi trạng thái trống, đang phục vụ hoặc cần dọn dẹp',
    },
  },
  MENU_VIEW: {
    name: { en: 'View Menu', vi: 'Xem thực đơn' },
    description: {
      en: 'Browse categories and menu items',
      vi: 'Xem danh mục và danh sách món ăn',
    },
  },
  MENU_MANAGE: {
    name: { en: 'Manage Menu', vi: 'Quản lý thực đơn' },
    description: {
      en: 'Create, update, or remove dishes and categories',
      vi: 'Tạo mới, chỉnh sửa hoặc xóa món ăn và danh mục',
    },
  },
  INVENTORY_VIEW: {
    name: { en: 'View Inventory', vi: 'Xem tồn kho' },
    description: {
      en: 'View stock levels and inventory alerts',
      vi: 'Theo dõi số lượng tồn kho và cảnh báo thiếu hàng',
    },
  },
  INVENTORY_MANAGE: {
    name: { en: 'Manage Inventory', vi: 'Quản lý tồn kho' },
    description: {
      en: 'Perform stock adjustments and receipts',
      vi: 'Thực hiện phiếu nhập kho và điều chỉnh tồn kho',
    },
  },
  RECIPE_MANAGE: {
    name: { en: 'Manage Recipes', vi: 'Quản lý định mức công thức' },
    description: {
      en: 'Configure dish recipes and BOM ingredients',
      vi: 'Cấu hình công thức món ăn và định mức nguyên liệu',
    },
  },
  ORDER_VIEW: {
    name: { en: 'View Orders', vi: 'Xem đơn hàng' },
    description: {
      en: 'View dining orders and items',
      vi: 'Xem chi tiết đơn gọi món và trạng thái món',
    },
  },
  ORDER_CREATE: {
    name: { en: 'Create Order', vi: 'Tạo đơn gọi món' },
    description: {
      en: 'Take customer orders and dispatch to kitchen',
      vi: 'Ghi nhận gọi món và gửi phiếu xuống bếp',
    },
  },
  ORDER_CANCEL: {
    name: { en: 'Cancel Order', vi: 'Hủy đơn gọi món' },
    description: {
      en: 'Cancel active dining orders or items',
      vi: 'Hủy đơn gọi món hoặc từng món đang xử lý',
    },
  },
  KITCHEN_VIEW: {
    name: { en: 'View Kitchen Queue', vi: 'Xem hàng đợi bếp' },
    description: {
      en: 'View kitchen display system (KDS) order items',
      vi: 'Xem danh sách món chờ chế biến trên màn hình bếp',
    },
  },
  KITCHEN_MANAGE: {
    name: { en: 'Manage Kitchen Prep', vi: 'Điều phối chế biến bếp' },
    description: {
      en: 'Update cooking, ready, and served states',
      vi: 'Cập nhật trạng thái đang nấu, sẵn sàng và đã phục vụ',
    },
  },
  BILL_VIEW: {
    name: { en: 'View Bills', vi: 'Xem hóa đơn' },
    description: {
      en: 'View dining session bills and checkout details',
      vi: 'Xem hóa đơn phiên dùng bữa và chi tiết thanh toán',
    },
  },
  BILL_CREATE: {
    name: { en: 'Create Bill', vi: 'Tạo hóa đơn' },
    description: {
      en: 'Generate bills for dining sessions',
      vi: 'Tạo hóa đơn tính tiền cho phiên dùng bữa',
    },
  },
  PAYMENT_PROCESS: {
    name: { en: 'Process Payments', vi: 'Xử lý thanh toán' },
    description: {
      en: 'Collect payments via Cash, MoMo, VNPay, Bank',
      vi: 'Thu tiền qua Tiền mặt, MoMo, VNPay hoặc Chuyển khoản',
    },
  },
  REFUND_PROCESS: {
    name: { en: 'Process Refunds', vi: 'Xử lý hoàn tiền' },
    description: {
      en: 'Approve and execute payment refunds',
      vi: 'Phê duyệt và thực hiện hoàn tiền giao dịch',
    },
  },
  PROMOTION_MANAGE: {
    name: { en: 'Manage Promotions', vi: 'Quản lý khuyến mãi' },
    description: {
      en: 'Configure discount codes and vouchers',
      vi: 'Thiết lập mã ưu đãi và chương trình khuyến mãi',
    },
  },
  ATTENDANCE_CHECKIN: {
    name: { en: 'Staff Check-In/Out', vi: 'Chấm công vào/ra ca' },
    description: {
      en: 'Perform GPS/WiFi shift check-in and out',
      vi: 'Thực hiện chấm công vào và ra ca qua GPS/Wi-Fi',
    },
  },
  ATTENDANCE_VIEW: {
    name: { en: 'View Attendance', vi: 'Xem nhật ký chấm công' },
    description: {
      en: 'Monitor daily staff attendance logs',
      vi: 'Theo dõi dữ liệu chấm công hàng ngày của nhân viên',
    },
  },
  SHIFT_VIEW: {
    name: { en: 'View Shifts', vi: 'Xem lịch ca làm việc' },
    description: {
      en: 'View scheduled shifts and assignments',
      vi: 'Xem danh sách ca trực và phân công nhân sự',
    },
  },
  SHIFT_MANAGE: {
    name: { en: 'Manage Shifts', vi: 'Quản lý ca làm việc' },
    description: {
      en: 'Create and assign staff work shifts',
      vi: 'Tạo ca trực và phân công nhân viên theo ca',
    },
  },
  LEAVE_REQUEST: {
    name: { en: 'Request Leave', vi: 'Gửi đơn nghỉ phép' },
    description: {
      en: 'Submit personal leave requests',
      vi: 'Tạo và gửi yêu cầu xin nghỉ phép cá nhân',
    },
  },
  LEAVE_APPROVE: {
    name: { en: 'Approve Leave', vi: 'Phê duyệt nghỉ phép' },
    description: {
      en: 'Review and approve/reject staff leave requests',
      vi: 'Xem xét và duyệt hoặc từ chối đơn nghỉ phép',
    },
  },
  RESERVATION_VIEW: {
    name: { en: 'View Reservations', vi: 'Xem đặt bàn' },
    description: {
      en: 'View table reservation bookings',
      vi: 'Xem danh sách lịch đặt bàn của khách',
    },
  },
  RESERVATION_CREATE: {
    name: { en: 'Create Reservation', vi: 'Tạo lịch đặt bàn' },
    description: {
      en: 'Book a table reservation',
      vi: 'Đặt bàn trước cho khách hàng',
    },
  },
  RESERVATION_MANAGE: {
    name: { en: 'Manage Reservations', vi: 'Quản lý đặt bàn' },
    description: {
      en: 'Confirm, modify, or cancel reservations',
      vi: 'Xác nhận, điều chỉnh hoặc hủy lịch đặt bàn',
    },
  },
  REPORT_VIEW: {
    name: { en: 'View Reports', vi: 'Xem báo cáo tài chính' },
    description: {
      en: 'Access revenue, cost, and sales performance reports',
      vi: 'Truy cập báo cáo doanh thu, chi phí và hiệu suất bán hàng',
    },
  },
  ANALYTICS_VIEW: {
    name: { en: 'View AI Insights', vi: 'Xem phân tích chuyên sâu' },
    description: {
      en: 'View dish profitability, forecast, and anomaly alerts',
      vi: 'Xem phân tích lợi nhuận món, dự báo và cảnh báo bất thường',
    },
  },
};

// ---------------------------------------------------------------------------
// 5. Menu Categories, Dishes, Descriptions, Modifiers & Stations
// ---------------------------------------------------------------------------
export const CATEGORY_MAPPINGS: Record<string, BilingualLabel> = {
  All: { en: 'All', vi: 'Tất cả' },
  Appetizers: { en: 'Appetizers', vi: 'Món khai vị' },
  'Main Courses': { en: 'Main Courses', vi: 'Món chính' },
  'Seafood Specialties': { en: 'Seafood Specialties', vi: 'Đặc sản hải sản' },
  'Side Dishes & Rice': { en: 'Side Dishes & Rice', vi: 'Món ăn kèm & Cơm' },
  Desserts: { en: 'Desserts', vi: 'Món tráng miệng' },
  Beverages: { en: 'Beverages', vi: 'Đồ uống' },
  Hotpot: { en: 'Hotpot', vi: 'Lẩu' },
  'BBQ / Grill': { en: 'BBQ / Grill', vi: 'Nướng / BBQ' },
  Drinks: { en: 'Drinks', vi: 'Thức uống' },
  General: { en: 'General', vi: 'Tổng hợp' },
  Uncategorized: { en: 'Uncategorized', vi: 'Chưa phân loại' },
  'Meat & Poultry': { en: 'Meat & Poultry', vi: 'Thịt & Gia cầm' },
  Seafood: { en: 'Seafood', vi: 'Hải sản' },
  Produce: { en: 'Produce', vi: 'Rau củ quả tươi' },
  'Dry Goods & Beverages': { en: 'Dry Goods & Beverages', vi: 'Đồ khô & Pha chế' },
};

const SEEDED_DISH_GROUPS: Array<{
  keys: string[];
  label: BilingualLabel;
}> = [
  {
    keys: [
      'Crispy Vietnamese Spring Rolls (Nem Ran)',
      'Crispy Vietnamese Spring Rolls',
      'Nem Ran',
      'Nem Rán Giòn Truyền Thống',
    ],
    label: { en: 'Crispy Vietnamese Spring Rolls', vi: 'Nem Rán Giòn Truyền Thống' },
  },
  {
    keys: [
      'Fresh Green Papaya Salad with Prawns (Goi Du Du Tom)',
      'Fresh Green Papaya Salad with Prawns',
      'Goi Du Du Tom',
      'Gỏi Đu Đủ Tôm Tươi',
    ],
    label: { en: 'Fresh Green Papaya Salad with Prawns', vi: 'Gỏi Đu Đủ Tôm Tươi' },
  },
  {
    keys: [
      'Special Traditional Beef Pho (Pho Bo Dac Biet)',
      'Special Traditional Beef Pho',
      'Pho Bo Dac Biet',
      'Phở Bò Đặc Biệt',
    ],
    label: { en: 'Special Traditional Beef Pho', vi: 'Phở Bò Đặc Biệt' },
  },
  {
    keys: [
      'Hanoi Grilled Pork with Vermicelli (Bun Cha Ha Noi)',
      'Hanoi Grilled Pork with Vermicelli',
      'Bun Cha Ha Noi',
      'Bún Chả Hà Nội',
    ],
    label: { en: 'Hanoi Grilled Pork with Vermicelli', vi: 'Bún Chả Hà Nội' },
  },
  {
    keys: [
      'Caramelized Pork Belly in Claypot (Thit Kho To)',
      'Caramelized Pork Belly in Claypot',
      'Thit Kho To',
      'Thịt Kho Tộ',
    ],
    label: { en: 'Caramelized Pork Belly in Claypot', vi: 'Thịt Kho Tộ' },
  },
  {
    keys: [
      'Garlic Butter Tiger Prawns (Tom Sot Bo Toi)',
      'Garlic Butter Tiger Prawns',
      'Tom Sot Bo Toi',
      'Tôm Sú Sốt Bơ Tỏi',
    ],
    label: { en: 'Garlic Butter Tiger Prawns', vi: 'Tôm Sú Sốt Bơ Tỏi' },
  },
  {
    keys: [
      'Morning Glory Stir-fried with Garlic (Rau Muong Xao Toi)',
      'Morning Glory Stir-fried with Garlic',
      'Rau Muong Xao Toi',
      'Rau Muống Xào Tỏi',
    ],
    label: { en: 'Morning Glory Stir-fried with Garlic', vi: 'Rau Muống Xào Tỏi' },
  },
  {
    keys: [
      'Steamed Fragrant Jasmine Rice (Com Trang)',
      'Steamed Fragrant Jasmine Rice',
      'Com Trang',
      'Cơm Trắng Gạo Thơm',
    ],
    label: { en: 'Steamed Fragrant Jasmine Rice', vi: 'Cơm Trắng Gạo Thơm' },
  },
  {
    keys: [
      'Vietnamese Caramel Flan (Banh Flan)',
      'Vietnamese Caramel Flan',
      'Banh Flan',
      'Bánh Flan Caramen',
    ],
    label: { en: 'Vietnamese Caramel Flan', vi: 'Bánh Flan Caramen' },
  },
  {
    keys: [
      'Vietnamese Iced Coffee with Condensed Milk (Ca Phe Sua Da)',
      'Vietnamese Iced Coffee with Condensed Milk',
      'Ca Phe Sua Da',
      'Cà Phê Sữa Đá',
    ],
    label: { en: 'Vietnamese Iced Coffee with Condensed Milk', vi: 'Cà Phê Sữa Đá' },
  },
  {
    keys: [
      'Fresh Lime Juice with Mint (Nuoc Chanh Tuoi)',
      'Fresh Lime Juice with Mint',
      'Nuoc Chanh Tuoi',
      'Nước Chanh Tươi Bạc Hà',
    ],
    label: { en: 'Fresh Lime Juice with Mint', vi: 'Nước Chanh Tươi Bạc Hà' },
  },
];

export const DISH_NAME_MAPPINGS: Record<string, BilingualLabel> = {
  ...Object.fromEntries(
    SEEDED_DISH_GROUPS.flatMap((group) => group.keys.map((k) => [k, group.label]))
  ),

  // Mock / Prototype Dishes
  'Seafood Spicy Hotpot': { en: 'Seafood Spicy Hotpot', vi: 'Lẩu Hải Sản Cay' },
  'Lẩu Hải Sản Cay': { en: 'Seafood Spicy Hotpot', vi: 'Lẩu Hải Sản Cay' },
  'Grilled Ribeye Steak': { en: 'Grilled Ribeye Steak', vi: 'Bít Tết Thăn Ngoại Bò Mỹ Nướng' },
  'Bít Tết Thăn Ngoại Bò Mỹ Nướng': {
    en: 'Grilled Ribeye Steak',
    vi: 'Bít Tết Thăn Ngoại Bò Mỹ Nướng',
  },
  'Grilled Wagyu Skewers (x4)': {
    en: 'Grilled Wagyu Skewers (x4)',
    vi: 'Xiên Bò Wagyu Nướng (4 xiên)',
  },
  'US Beef Slices': { en: 'US Beef Slices', vi: 'Thịt Bò Mỹ Thái Lát Nhúng Lẩu' },
  'Iced Herbal Tea': { en: 'Iced Herbal Tea', vi: 'Trà Thảo Mộc Đá' },
  'Spring Rolls Platter': { en: 'Spring Rolls Platter', vi: 'Đĩa Nem Rán Thập Cẩm' },
  'Fresh Atlantic Salmon Fillet': {
    en: 'Fresh Atlantic Salmon Fillet',
    vi: 'Phi Lê Cá Hồi Na Uy Áp Chảo',
  },
  'Fresh Oysters Rockefeller': {
    en: 'Fresh Oysters Rockefeller',
    vi: 'Hàu Sữa Nướng Phô Mai Bơ Tỏi',
  },
  'Specialty Banquet Set': { en: 'Specialty Banquet Set', vi: 'Set Tiệc Đặc Biệt' },
  'Dine-In Menu Order': { en: 'Dine-In Menu Order', vi: 'Đơn gọi món tại bàn' },
  'Avocado Smoothie': { en: 'Avocado Smoothie', vi: 'Sinh Tố Bơ' },
  'Salmon Sashimi': { en: 'Salmon Sashimi', vi: 'Sashimi Cá Hồi' },
  'Unknown Dish': { en: 'Unknown Dish', vi: 'Món ăn chưa xác định' },
};

export const DISH_DESCRIPTION_MAPPINGS: Record<string, BilingualLabel> = {
  'Pork, shrimp, wood ear mushroom and vermicelli wrapped in crispy rice paper.': {
    en: 'Pork, shrimp, wood ear mushroom and vermicelli wrapped in crispy rice paper.',
    vi: 'Thịt heo, tôm, mộc nhĩ và miến cuốn bánh tráng chiên giòn rụm.',
  },
  'Shredded crunchy green papaya, sweet-sour lime dressing, poached prawns and crushed peanuts.': {
    en: 'Shredded crunchy green papaya, sweet-sour lime dressing, poached prawns and crushed peanuts.',
    vi: 'Đu đủ xanh bào giòn trộn nước mắm chanh chua ngọt, tôm luộc và đậu phộng rang.',
  },
  '24-hour slow-cooked marrow bone broth, premium sliced sirloin and brisket with fresh herbs.': {
    en: '24-hour slow-cooked marrow bone broth, premium sliced sirloin and brisket with fresh herbs.',
    vi: 'Nước dùng xương ống hầm 24 giờ cùng thịt thăn, gầu bò thái lát và rau thơm tươi.',
  },
  'Charcoal-grilled pork patties, crispy spring roll, fresh rice noodles, and savory dipping sauce.': {
    en: 'Charcoal-grilled pork patties, crispy spring roll, fresh rice noodles, and savory dipping sauce.',
    vi: 'Chả thịt nướng than hoa, nem rán, bún tươi và nước chấm chua ngọt truyền thống.',
  },
  'Tender pork belly braised in rich coconut water, pepper, and caramelized fish sauce.': {
    en: 'Tender pork belly braised in rich coconut water, pepper, and caramelized fish sauce.',
    vi: 'Thịt ba chỉ kho mềm trong nước dừa tươi, tiêu xay và nước mắm thắng caramel đậm đà.',
  },
  'Jumbo tiger prawns sautéed with French Normandy butter, roasted garlic, and parsley.': {
    en: 'Jumbo tiger prawns sautéed with French Normandy butter, roasted garlic, and parsley.',
    vi: 'Tôm sú cỡ lớn áp chảo cùng bơ Pháp, tỏi phi thơm và rau mùi tây.',
  },
  'Crisp green morning glory flash-fried in hot wok with fragrant crushed garlic.': {
    en: 'Crisp green morning glory flash-fried in hot wok with fragrant crushed garlic.',
    vi: 'Rau muống xanh giòn xào lửa lớn cùng tỏi đập dập thơm lừng.',
  },
  'Steamed premium Vietnamese ST25 rice bowl.': {
    en: 'Steamed premium Vietnamese ST25 rice bowl.',
    vi: 'Cơm nóng dẻo thơm nấu từ gạo ST25 thượng hạng.',
  },
  'Silky smooth egg custard topped with bitter coffee and dark caramel syrup.': {
    en: 'Silky smooth egg custard topped with bitter coffee and dark caramel syrup.',
    vi: 'Bánh flan trứng sữa mịn màng kết hợp cà phê đắng và sốt caramen.',
  },
  'Slow-dripped dark Robusta coffee with sweetened condensed milk over crushed ice.': {
    en: 'Slow-dripped dark Robusta coffee with sweetened condensed milk over crushed ice.',
    vi: 'Cà phê Robusta rang đậm pha phin truyền thống hòa quyện sữa đặc và đá bào.',
  },
  'Freshly squeezed Dalat limes with crushed mint leaves and cane sugar syrup.': {
    en: 'Freshly squeezed Dalat limes with crushed mint leaves and cane sugar syrup.',
    vi: 'Chanh tươi Đà Lạt vắt kết hợp lá bạc hà giã nhẹ và nước đường mía thanh mát.',
  },
  'Fresh prawns, squid, clams, spicy broth.': {
    en: 'Fresh prawns, squid, clams, spicy broth.',
    vi: 'Tôm tươi, mực, nghêu và nước dùng lẩu cay đậm vị.',
  },
  '300g US Beef, garlic butter, asparagus.': {
    en: '300g US Beef, garlic butter, asparagus.',
    vi: '300g thăn ngoại bò Mỹ, bơ tỏi thơm và măng tây xanh.',
  },
  'Tender Australian Wagyu beef with teriyaki glaze.': {
    en: 'Tender Australian Wagyu beef with teriyaki glaze.',
    vi: 'Thịt bò Wagyu Úc mềm mọng phủ sốt teriyaki nướng thơm.',
  },
  'Thinly sliced US choice beef for hotpot dipping.': {
    en: 'Thinly sliced US choice beef for hotpot dipping.',
    vi: 'Thịt bò Mỹ thái lát mỏng chuyên dùng nhúng lẩu.',
  },
  'Refreshing organic cold-brewed herbal tea.': {
    en: 'Refreshing organic cold-brewed herbal tea.',
    vi: 'Trà thảo mộc hữu cơ ủ lạnh thanh mát giải nhiệt.',
  },
  'Traditional fried pork & mushroom spring rolls (6 pcs).': {
    en: 'Traditional fried pork & mushroom spring rolls (6 pcs).',
    vi: 'Nem rán truyền thống nhân thịt heo và nấm hương (6 cuốn).',
  },
  'Pan-seared salmon with lemon dill butter sauce.': {
    en: 'Pan-seared salmon with lemon dill butter sauce.',
    vi: 'Cá hồi áp chảo dùng kèm sốt bơ chanh thì là.',
  },
  'Baked oysters with spinach, herbs, and parmesan.': {
    en: 'Baked oysters with spinach, herbs, and parmesan.',
    vi: 'Hàu tươi đút lò cùng cải bó xôi, thảo mộc và phô mai Parmesan.',
  },
};

export const MODIFIER_MAPPINGS: Record<string, BilingualLabel> = {
  Default: { en: 'Default', vi: 'Mặc định' },
  'Less Spicy': { en: 'Less Spicy', vi: 'Ít cay' },
  'Standard Spicy': { en: 'Standard Spicy', vi: 'Cay vừa' },
  'Extra Spicy': { en: 'Extra Spicy', vi: 'Siêu cay' },
  'Medium Rare': { en: 'Medium Rare', vi: 'Tái vừa' },
  Medium: { en: 'Medium', vi: 'Chín vừa' },
  'Well Done': { en: 'Well Done', vi: 'Chín kỹ' },
  'Less Sweet': { en: 'Less Sweet', vi: 'Ít ngọt' },
  'Regular Sweet': { en: 'Regular Sweet', vi: 'Ngọt tiêu chuẩn' },
};

export const STATION_MAPPINGS: Record<string, BilingualLabel> = {
  All: { en: 'All Stations', vi: 'Tất cả khu bếp' },
  Pantry: { en: 'Pantry', vi: 'Bếp nguội / Khai vị' },
  Grill: { en: 'Grill', vi: 'Bếp nướng' },
  'Hot Line': { en: 'Hot Line', vi: 'Bếp nóng / Lẩu' },
  Bar: { en: 'Bar', vi: 'Quầy pha chế' },
  'Station 1 (Pantry)': { en: 'Station 1 (Pantry)', vi: 'Trạm 1 (Bếp nguội)' },
  'Station 2 (Grill)': { en: 'Station 2 (Grill)', vi: 'Trạm 2 (Bếp nướng)' },
  'Station 2 - Grill': { en: 'Station 2 - Grill', vi: 'Trạm 2 - Bếp nướng' },
  'Station 3 (Hot Line)': { en: 'Station 3 (Hot Line)', vi: 'Trạm 3 (Bếp nóng)' },
  'Station 4 (Bar)': { en: 'Station 4 (Bar)', vi: 'Trạm 4 (Quầy pha chế)' },
};

// ---------------------------------------------------------------------------
// 6. Inventory Items, Units, Shifts, Tiers, Promotions & Areas
// ---------------------------------------------------------------------------
export const INVENTORY_ITEM_MAPPINGS: Record<string, BilingualLabel> = {
  ingredient: { en: 'Ingredient', vi: 'Nguyên liệu' },
  'Beef Brisket & Sirloin': { en: 'Beef Brisket & Sirloin', vi: 'Thịt gầu & thăn bò' },
  'Pho Rice Noodles': { en: 'Pho Rice Noodles', vi: 'Bánh phở tươi' },
  'Pork Belly': { en: 'Pork Belly', vi: 'Thịt ba chỉ heo' },
  'Tiger Prawns': { en: 'Tiger Prawns', vi: 'Tôm sú tươi' },
  'Tiger Prawns (Size 20/25)': { en: 'Tiger Prawns (Size 20/25)', vi: 'Tôm sú cỡ 20/25' },
  'Morning Glory Greens': { en: 'Morning Glory Greens', vi: 'Rau muống tươi' },
  'Jasmine Rice ST25': { en: 'Jasmine Rice ST25', vi: 'Gạo thơm ST25' },
  'Robusta Coffee Beans': { en: 'Robusta Coffee Beans', vi: 'Cà phê hạt Robusta' },
  'Condensed Milk (Can 380g)': { en: 'Condensed Milk (Can 380g)', vi: 'Sữa đặc (Lon 380g)' },
  'Fresh Chicken Eggs': { en: 'Fresh Chicken Eggs', vi: 'Trứng gà tươi' },
  'Garlic & Shallots': { en: 'Garlic & Shallots', vi: 'Tỏi & Hành tím' },
  'Fish Sauce 40°N': { en: 'Fish Sauce 40°N', vi: 'Nước mắm 40° đạm' },
  'Cooking Oil': { en: 'Cooking Oil', vi: 'Dầu ăn tinh luyện' },
  'Dalat Limes & Herbs': { en: 'Dalat Limes & Herbs', vi: 'Chanh Đà Lạt & Rau thơm' },
  'Truffle Finishing Oil': { en: 'Truffle Finishing Oil', vi: 'Dầu nấm Truffle' },
  'US Choice Ribeye Beef': { en: 'US Choice Ribeye Beef', vi: 'Thăn ngoại bò Mỹ Choice' },
  'Fresh Atlantic Salmon': { en: 'Fresh Atlantic Salmon', vi: 'Cá hồi Đại Tây Dương tươi' },
  'Fresh Oysters': { en: 'Fresh Oysters', vi: 'Hàu sữa tươi' },
  'US Beef Slices (Pre-cut)': { en: 'US Beef Slices (Pre-cut)', vi: 'Bò Mỹ thái lát sẵn' },
  'Fresh Green Asparagus': { en: 'Fresh Green Asparagus', vi: 'Măng tây xanh tươi' },
  'Fresh Garlic Butter': { en: 'Fresh Garlic Butter', vi: 'Bơ tỏi tươi' },
  'Cold-Brew Herbal Blend': { en: 'Cold-Brew Herbal Blend', vi: 'Trà thảo mộc ủ lạnh' },
};

export const UNIT_MAPPINGS: Record<string, BilingualLabel> = {
  kg: { en: 'kg', vi: 'kg' },
  g: { en: 'g', vi: 'g' },
  gram: { en: 'gram', vi: 'gam' },
  Grams: { en: 'Grams', vi: 'Gam' },
  liter: { en: 'liter', vi: 'lít' },
  l: { en: 'L', vi: 'lít' },
  ml: { en: 'ml', vi: 'ml' },
  can: { en: 'can', vi: 'lon' },
  piece: { en: 'piece', vi: 'quả / cái' },
  pcs: { en: 'pcs', vi: 'con / cái' },
  bottle: { en: 'bottle', vi: 'chai' },
  portion: { en: 'portion', vi: 'phần' },
  portions: { en: 'portions', vi: 'phần' },
};

export const SHIFT_MAPPINGS: Record<string, BilingualLabel> = {
  'Morning Shift': { en: 'Morning Shift', vi: 'Ca sáng' },
  'Evening Shift': { en: 'Evening Shift', vi: 'Ca tối' },
  'Ad-hoc Check-in': { en: 'Unscheduled / Extra Shift', vi: 'Ca phát sinh ngoài lịch' },
  'Morning (08:00 - 16:00)': { en: 'Morning (08:00 - 16:00)', vi: 'Ca sáng (08:00 - 16:00)' },
  'Morning (08:00 - 16:30)': { en: 'Morning (08:00 - 16:30)', vi: 'Ca sáng (08:00 - 16:30)' },
  'Evening (16:00 - 23:00)': { en: 'Evening (16:00 - 23:00)', vi: 'Ca tối (16:00 - 23:00)' },
  'Evening (16:30 - 23:00)': { en: 'Evening (16:30 - 23:00)', vi: 'Ca tối (16:30 - 23:00)' },
  'Evening (17:00 - 22:30)': { en: 'Evening (17:00 - 22:30)', vi: 'Ca tối (17:00 - 22:30)' },
  'Evening (17:00 - 23:00)': { en: 'Evening (17:00 - 23:00)', vi: 'Ca tối (17:00 - 23:00)' },
  'Evening (17:30 - 23:00)': { en: 'Evening (17:30 - 23:00)', vi: 'Ca tối (17:30 - 23:00)' },
  'Evening Shift (17:00 - 23:00)': {
    en: 'Evening Shift (17:00 - 23:00)',
    vi: 'Ca tối (17:00 - 23:00)',
  },
};

export const TIER_MAPPINGS: Record<string, BilingualLabel> = {
  Silver: { en: 'Silver', vi: 'Hạng Bạc' },
  Gold: { en: 'Gold', vi: 'Hạng Vàng' },
  Platinum: { en: 'Platinum', vi: 'Hạng Bạch Kim' },
  'Diamond VIP': { en: 'Diamond VIP', vi: 'VIP Kim Cương' },
};

export const AREA_MAPPINGS: Record<string, BilingualLabel> = {
  'Main Hall': { en: 'Main Hall', vi: 'Sảnh chính' },
  VIP: { en: 'VIP', vi: 'Phòng VIP' },
  Takeaway: { en: 'Takeaway', vi: 'Mang đi' },
  'Indoor Dining Room': { en: 'Indoor Dining Room', vi: 'Phòng ăn trong nhà' },
  'Garden Terrace Patio': { en: 'Garden Terrace Patio', vi: 'Sân vườn ngoài trời' },
  'VIP Private Dining Room': { en: 'VIP Private Dining Room', vi: 'Phòng VIP riêng tư' },
  'VIP Suite 01': { en: 'VIP Suite 01', vi: 'Phòng VIP 01' },
  'VIP Suite 02': { en: 'VIP Suite 02', vi: 'Phòng VIP 02' },
  'Takeaway #098': { en: 'Takeaway #098', vi: 'Mang đi #098' },
  'Takeaway #101': { en: 'Takeaway #101', vi: 'Mang đi #101' },
};

export const PROMOTION_DESCRIPTION_MAPPINGS: Record<string, BilingualLabel> = {
  '10% discount for first-time dining guests': {
    en: '10% discount for first-time dining guests',
    vi: 'Giảm 10% cho khách dùng bữa lần đầu',
  },
  'Direct 30,000 VND discount on weekday lunch orders over 150,000 VND': {
    en: 'Direct 30,000 VND discount on weekday lunch orders over 150,000 VND',
    vi: 'Giảm trực tiếp 30.000 ₫ cho đơn bữa trưa ngày thường từ 150.000 ₫',
  },
  '15% exclusive discount for VIP room banquet bookings': {
    en: '15% exclusive discount for VIP room banquet bookings',
    vi: 'Giảm 15% độc quyền khi đặt tiệc tại phòng VIP',
  },
  'Evening Happy Hour 10% Off': {
    en: 'Evening Happy Hour 10% Off',
    vi: 'Ưu đãi Giờ Vàng buổi tối giảm 10%',
  },
  'Summer Fest 20% Off': {
    en: 'Summer Fest 20% Off',
    vi: 'Lễ hội mùa hè giảm 20%',
  },
  'Special Promo 35% Off': {
    en: 'Special Promo 35% Off',
    vi: 'Ưu đãi đặc biệt giảm 35%',
  },
  'New Diner Welcome 5% Off': {
    en: 'New Diner Welcome 5% Off',
    vi: 'Chào mừng thực khách mới giảm 5%',
  },
};

// ---------------------------------------------------------------------------
// 7. Known Backend Narratives, Entities & API Error Patterns
// ---------------------------------------------------------------------------
export const BACKEND_TEXT_MAPPINGS: Record<string, BilingualLabel> = {
  // Dish Profitability calculationNote
  'COGS is estimated using the latest available ingredient purchase prices. It does not represent historical purchase costs at the time of sale. Item gross revenue is pre-discount as promotional discounts apply at the bill/dining-session level.':
    {
      en: 'COGS is estimated using the latest available ingredient purchase prices. It does not represent historical purchase costs at the time of sale. Item gross revenue is pre-discount as promotional discounts apply at the bill/dining-session level.',
      vi: 'Giá vốn hàng bán được ước tính theo giá nhập nguyên liệu gần nhất hiện có, không phản ánh giá nhập lịch sử tại thời điểm bán. Doanh thu món ăn là doanh thu gộp trước giảm giá vì ưu đãi được áp dụng ở cấp hóa đơn hoặc phiên dùng bữa.',
    },
  // Revenue Analytics dishSales.calculationNote
  'grossRevenue = sum(quantity × unitPrice at order time) for SERVED items in SERVED/COMPLETED orders. Bill-level discounts are not allocated to individual dishes because bills reference dining sessions rather than individual orders or items; reliable per-dish net revenue allocation is therefore not supported in the current schema topology. revenueSharePct denominator = totalEligibleGrossRevenue (sum of all dish grossRevenue in this response).':
    {
      en: 'grossRevenue = sum(quantity × unitPrice at order time) for SERVED items in SERVED/COMPLETED orders. Bill-level discounts are not allocated to individual dishes because bills reference dining sessions rather than individual orders or items; reliable per-dish net revenue allocation is therefore not supported in the current schema topology. revenueSharePct denominator = totalEligibleGrossRevenue (sum of all dish grossRevenue in this response).',
      vi: 'Doanh thu gộp từng món = tổng(số lượng × đơn giá tại thời điểm gọi món) đối với các món đã phục vụ thuộc đơn đã phục vụ hoặc hoàn thành. Giảm giá cấp hóa đơn không phân bổ xuống từng món do hóa đơn gắn với phiên dùng bữa thay vì từng món riêng lẻ. Mẫu số tỷ trọng doanh thu là tổng doanh thu gộp hợp lệ của toàn bộ món trong kỳ.',
    },
  'Gross Profit (Revenue - COGS); Net Profit excludes unmodeled operating overhead.': {
    en: 'Gross Profit (Revenue - COGS); Net Profit excludes unmodeled operating overhead.',
    vi: 'Lợi nhuận gộp (Doanh thu − Giá vốn hàng bán); chưa khấu trừ chi phí vận hành ngoài mô hình.',
  },
  'Statistical Baseline Projection (Historical Moving Average)': {
    en: 'Statistical Baseline Projection (Historical Moving Average)',
    vi: 'Dự báo nền thống kê (Trung bình trượt lịch sử)',
  },
  'Statistical Baseline Projection (Order Velocity)': {
    en: 'Statistical Baseline Projection (Order Velocity)',
    vi: 'Dự báo nền thống kê (Tốc độ gọi món)',
  },
  '±12% Heuristic Band': {
    en: '±12% Heuristic Band',
    vi: 'Biên dao động ±12% theo kinh nghiệm thống kê',
  },
  'Restock Alert: Truffle Finishing Oil below safe margin': {
    en: 'Restock Alert: Truffle Finishing Oil below safe margin',
    vi: 'Cảnh báo nhập kho: Dầu nấm Truffle dưới ngưỡng an toàn',
  },
  'Current stock is 1.5 bottles against minimum threshold of 3.0 bottles. Order replenishment from gourmet supplier.':
    {
      en: 'Current stock is 1.5 bottles against minimum threshold of 3.0 bottles. Order replenishment from gourmet supplier.',
      vi: 'Tồn kho hiện tại là 1,5 chai so với ngưỡng tối thiểu 3,0 chai. Vui lòng đặt bổ sung từ nhà cung cấp.',
    },
  'Unusual cooking oil consumption detected on shift Nov 22: 45% above expected BOM recipe baseline.':
    {
      en: 'Unusual cooking oil consumption detected on shift Nov 22: 45% above expected BOM recipe baseline.',
      vi: 'Phát hiện tiêu hao dầu ăn bất thường trong ca ngày 22/11: cao hơn 45% so với định mức công thức dự kiến.',
    },
  'ROP = (AverageDailyDemand × LeadTime) + SafetyStock': {
    en: 'ROP = (Average Daily Demand × Lead Time) + Safety Stock',
    vi: 'Điểm đặt hàng lại = (Nhu cầu trung bình ngày × Thời gian giao hàng) + Tồn kho an toàn',
  },
  // MockStore & Table Notes / Operational Messages
  'Bill Requested by Diner': {
    en: 'Bill Requested by Diner',
    vi: 'Khách đã yêu cầu tính tiền',
  },
  'Settled (Needs sanitize & busing)': {
    en: 'Settled (Needs sanitize & busing)',
    vi: 'Đã thanh toán (Cần thu dọn & vệ sinh)',
  },
  'Sanitized & Ready': {
    en: 'Sanitized & Ready',
    vi: 'Đã vệ sinh & Sẵn sàng',
  },
  'Disabled by Kitchen Staff': {
    en: 'Disabled by Kitchen Staff',
    vi: 'Đã tạm khóa bởi Bộ phận Bếp',
  },
  'Approved by Duty Manager': {
    en: 'Approved by Duty Manager',
    vi: 'Đã được Quản lý ca phê duyệt',
  },
  'Rejected by Duty Manager (Policy Violation)': {
    en: 'Rejected by Duty Manager (Policy Violation)',
    vi: 'Bị Quản lý ca từ chối (Vi phạm chính sách)',
  },
  'Cancelled by user': {
    en: 'Cancelled by user',
    vi: 'Đã hủy bởi khách hàng',
  },
  'Assistance Requested': {
    en: 'Assistance Requested',
    vi: 'Yêu cầu hỗ trợ tại bàn',
  },
  'Diner assistance requested at Table 05': {
    en: 'Diner assistance requested at Table 05',
    vi: 'Khách tại Bàn 05 yêu cầu nhân viên phục vụ',
  },
  'Active Guest Session': {
    en: 'Active Guest Session',
    vi: 'Phiên khách đang dùng bữa',
  },
  'Needs sanitize & reset': {
    en: 'Needs sanitize & reset',
    vi: 'Cần dọn dẹp & khử khuẩn',
  },
  'Disabled at 18:45 by Chef Hung (Inventory depleted)': {
    en: 'Disabled at 18:45 by Chef Hung (Inventory depleted)',
    vi: 'Đã khóa lúc 18:45 bởi Bếp trưởng Hùng (Hết nguyên liệu)',
  },
  'Cashier requested managerial override': {
    en: 'Cashier requested managerial override',
    vi: 'Thu ngân yêu cầu Quản lý phê duyệt vượt hạn mức',
  },
  None: {
    en: 'None',
    vi: 'Không có',
  },
  Standard: {
    en: 'Standard',
    vi: 'Tiêu chuẩn',
  },
  // Kitchen Spoilage Reasons
  'Overcooked / Burnt': {
    en: 'Overcooked / Burnt',
    vi: 'Nấu quá lửa / Bị cháy',
  },
  'Dropped Plate': {
    en: 'Dropped Plate / Spill',
    vi: 'Rơi vỡ đĩa / Đổ thức ăn',
  },
  'Modifier Mistake': {
    en: 'Preparation / Modifier Mistake',
    vi: 'Sai tùy chọn chế biến',
  },
  'Quality Issue': {
    en: 'Quality Issue / Ingredient Expired',
    vi: 'Vấn đề chất lượng / Nguyên liệu hết hạn',
  },
  // Cashier Approval Escalation Reasons
  'Guest Allergy / Dietary Change': {
    en: 'Guest Allergy / Dietary Change',
    vi: 'Khách dị ứng / Thay đổi chế độ ăn',
  },
  'Customer Cancelled Before Cooking': {
    en: 'Customer Cancelled Before Cooking',
    vi: 'Khách hủy món trước khi bếp chế biến',
  },
  'Accidental Duplicate Keying': {
    en: 'Accidental Duplicate Keying',
    vi: 'Nhập trùng món ngoài ý muốn',
  },
  'Kitchen Delay Exceeded 30 Mins': {
    en: 'Kitchen Delay Exceeded 30 Mins',
    vi: 'Bếp trễ vượt quá 30 phút',
  },
  'Customer Dissatisfaction': {
    en: 'Customer Dissatisfaction',
    vi: 'Khách hàng chưa hài lòng',
  },
  'VIP Owner Invitation (Exceeds 40% Policy Cap)': {
    en: 'VIP Owner Invitation (Exceeds 40% Policy Cap)',
    vi: 'Khách mời VIP của Chủ nhà hàng (Vượt trần 40%)',
  },
  'Corporate Banquet Partner Agreement': {
    en: 'Corporate Banquet Partner Agreement',
    vi: 'Hợp đồng tiệc đối tác doanh nghiệp',
  },
  'Customer Service Recovery Compensation': {
    en: 'Customer Service Recovery Compensation',
    vi: 'Bồi hoàn trải nghiệm dịch vụ khách hàng',
  },
  'Staff Family Special Discount (50%)': {
    en: 'Staff Family Special Discount (50%)',
    vi: 'Ưu đãi đặc biệt gia đình nhân viên (50%)',
  },
};

export const ENTITY_NAME_MAPPINGS: Record<string, BilingualLabel> = {
  User: { en: 'User', vi: 'Người dùng' },
  Order: { en: 'Order', vi: 'Đơn hàng' },
  OrderItem: { en: 'Order item', vi: 'Món trong đơn' },
  'Order item': { en: 'Order item', vi: 'Món trong đơn' },
  Bill: { en: 'Bill', vi: 'Hóa đơn' },
  Payment: { en: 'Payment', vi: 'Thanh toán' },
  Table: { en: 'Table', vi: 'Bàn ăn' },
  Reservation: { en: 'Reservation', vi: 'Lịch đặt bàn' },
  MenuItem: { en: 'Menu item', vi: 'Món ăn' },
  'Menu item': { en: 'Menu item', vi: 'Món ăn' },
  Dish: { en: 'Dish', vi: 'Món ăn' },
  Category: { en: 'Category', vi: 'Danh mục' },
  InventoryItem: { en: 'Inventory item', vi: 'Nguyên liệu kho' },
  'Inventory item': { en: 'Inventory item', vi: 'Nguyên liệu kho' },
  Ingredient: { en: 'Ingredient', vi: 'Nguyên liệu' },
  Anomaly: { en: 'Anomaly', vi: 'Cảnh báo bất thường' },
  Recommendation: { en: 'Recommendation', vi: 'Đề xuất' },
  Session: { en: 'Dining session', vi: 'Phiên dùng bữa' },
  DiningSession: { en: 'Dining session', vi: 'Phiên dùng bữa' },
  Shift: { en: 'Shift', vi: 'Ca làm việc' },
  LeaveRequest: { en: 'Leave request', vi: 'Đơn nghỉ phép' },
  Promotion: { en: 'Promotion', vi: 'Khuyến mãi' },
  Role: { en: 'Role', vi: 'Vai trò' },
  SystemConfig: { en: 'System Configuration', vi: 'Cấu hình hệ thống' },
};

export const DOMAIN_DICTIONARIES: Record<TranslationDomain, Record<string, BilingualLabel>> = {
  role: ROLE_MAPPINGS,
  department: DEPARTMENT_MAPPINGS,
  reservationStatus: RESERVATION_STATUS_MAPPINGS,
  sessionStatus: SESSION_STATUS_MAPPINGS,
  tableStatus: TABLE_STATUS_MAPPINGS,
  depositStatus: DEPOSIT_STATUS_MAPPINGS,
  orderStatus: ORDER_STATUS_MAPPINGS,
  orderItemStatus: ORDER_ITEM_STATUS_MAPPINGS,
  stockMovementType: STOCK_MOVEMENT_TYPE_MAPPINGS,
  billStatus: BILL_STATUS_MAPPINGS,
  paymentMethod: PAYMENT_METHOD_MAPPINGS,
  paymentStatus: PAYMENT_STATUS_MAPPINGS,
  attendanceStatus: ATTENDANCE_STATUS_MAPPINGS,
  leaveStatus: LEAVE_STATUS_MAPPINGS,
  forecastType: FORECAST_TYPE_MAPPINGS,
  recommendationType: RECOMMENDATION_TYPE_MAPPINGS,
  recommendationPriority: PRIORITY_MAPPINGS,
  recommendationStatus: RECOMMENDATION_STATUS_MAPPINGS,
  anomalyType: ANOMALY_TYPE_MAPPINGS,
  anomalySeverity: ANOMALY_SEVERITY_MAPPINGS,
  anomalyStatus: ANOMALY_STATUS_MAPPINGS,
  costingStatus: COSTING_STATUS_MAPPINGS,
  costingMethod: COSTING_METHOD_MAPPINGS,
  pricingMethod: PRICING_METHOD_MAPPINGS,
  costSource: COST_SOURCE_MAPPINGS,
  matrixClass: MATRIX_CLASS_MAPPINGS,
  comparisonStatus: COMPARISON_STATUS_MAPPINGS,
  demandLevel: DEMAND_LEVEL_MAPPINGS,
  stockStatus: STOCK_STATUS_MAPPINGS,
  riskLevel: PRIORITY_MAPPINGS,
  accountStatus: ACCOUNT_STATUS_MAPPINGS,
  dutyStatus: DUTY_STATUS_MAPPINGS,
  approvalStatus: LEAVE_STATUS_MAPPINGS,
  approvalType: APPROVAL_TYPE_MAPPINGS,
  approvalCategory: APPROVAL_CATEGORY_MAPPINGS,
  auditAction: AUDIT_ACTION_MAPPINGS,
  tier: TIER_MAPPINGS,
  shift: SHIFT_MAPPINGS,
  station: STATION_MAPPINGS,
  unit: UNIT_MAPPINGS,
  category: CATEGORY_MAPPINGS,
  modifier: MODIFIER_MAPPINGS,
};

// ---------------------------------------------------------------------------
// Collision-Safe Generic Status Index
// Any status key whose meaning differs across status domains is excluded from
// domainless lookup so generic translateStatus(val) never guesses wrong context.
// ---------------------------------------------------------------------------
const STATUS_DOMAIN_LIST: Array<Record<string, BilingualLabel>> = [
  RESERVATION_STATUS_MAPPINGS,
  SESSION_STATUS_MAPPINGS,
  TABLE_STATUS_MAPPINGS,
  DEPOSIT_STATUS_MAPPINGS,
  ORDER_STATUS_MAPPINGS,
  ORDER_ITEM_STATUS_MAPPINGS,
  BILL_STATUS_MAPPINGS,
  PAYMENT_STATUS_MAPPINGS,
  ATTENDANCE_STATUS_MAPPINGS,
  LEAVE_STATUS_MAPPINGS,
  RECOMMENDATION_STATUS_MAPPINGS,
  ANOMALY_STATUS_MAPPINGS,
  COSTING_STATUS_MAPPINGS,
  STOCK_STATUS_MAPPINGS,
  ACCOUNT_STATUS_MAPPINGS,
  DUTY_STATUS_MAPPINGS,
  MATRIX_CLASS_MAPPINGS,
  DEMAND_LEVEL_MAPPINGS,
  PRIORITY_MAPPINGS,
  ANOMALY_SEVERITY_MAPPINGS,
];

const UNAMBIGUOUS_STATUS_DICTIONARY: Record<string, BilingualLabel> = {};
const AMBIGUOUS_STATUS_KEYS = new Set<string>();

(() => {
  const buckets = new Map<string, Array<{ key: string; label: BilingualLabel }>>();
  for (const statusMap of STATUS_DOMAIN_LIST) {
    for (const [key, label] of Object.entries(statusMap)) {
      const upper = normalizeLookupKey(key).toUpperCase();
      const list = buckets.get(upper) || [];
      list.push({ key, label });
      buckets.set(upper, list);
    }
  }
  for (const [upper, entries] of buckets.entries()) {
    const signatures = new Set(entries.map((e) => `${e.label.en}|${e.label.vi}`));
    if (signatures.size > 1) {
      AMBIGUOUS_STATUS_KEYS.add(upper);
    } else {
      UNAMBIGUOUS_STATUS_DICTIONARY[entries[0].key] = entries[0].label;
    }
  }
})();

export function isAmbiguousStatusKey(status: string): boolean {
  return AMBIGUOUS_STATUS_KEYS.has(normalizeLookupKey(status).toUpperCase());
}

// ---------------------------------------------------------------------------
// 8. Exported Domain Translation Functions
// ---------------------------------------------------------------------------
export function translateEnumValue(
  domain: TranslationDomain,
  value: string | null | undefined,
  lang: SupportedLanguage,
  options?: UnknownFallbackOptions
): string {
  if (value === null || value === undefined || String(value).trim() === '') {
    return options?.emptyPlaceholder ?? '—';
  }
  const raw = String(value);
  if (domain === 'shift') {
    const adHocMatch = raw.trim().match(/^Ad-hoc Check-in(?:\s*#(\d+))?$/i);
    if (adHocMatch) {
      const suffix = adHocMatch[1] ? ` #${adHocMatch[1]}` : '';
      return lang === 'vi'
        ? `Ca phát sinh ngoài lịch${suffix}`
        : `Unscheduled / Extra Shift${suffix}`;
    }
  }
  const dict = DOMAIN_DICTIONARIES[domain];
  const found = dict ? findInDictionary(dict, raw) : undefined;
  if (found) return found[lang];
  return applyUnknownFallback(domain, raw, lang, options);
}

export function translateRoleValue(
  role: string | null | undefined,
  lang: SupportedLanguage,
  options?: UnknownFallbackOptions
): string {
  return translateEnumValue('role', role, lang, options);
}

export function translateStatusValue(
  status: string | null | undefined,
  lang: SupportedLanguage,
  domain?: TranslationDomain,
  options?: UnknownFallbackOptions
): string {
  if (domain) {
    return translateEnumValue(domain, status, lang, options);
  }
  if (status === null || status === undefined || String(status).trim() === '') {
    return options?.emptyPlaceholder ?? '—';
  }
  const raw = String(status);
  const normalizedUpper = normalizeLookupKey(raw).toUpperCase();
  if (AMBIGUOUS_STATUS_KEYS.has(normalizedUpper)) {
    return applyUnknownFallback('status.ambiguous', raw, lang, options);
  }
  const found = findInDictionary(UNAMBIGUOUS_STATUS_DICTIONARY, raw);
  if (found) return found[lang];
  return applyUnknownFallback('status', raw, lang, options);
}

export function translatePaymentMethodValue(
  method: string | null | undefined,
  lang: SupportedLanguage,
  options?: UnknownFallbackOptions
): string {
  if (!method || String(method).trim() === '') {
    return options?.emptyPlaceholder ?? '—';
  }
  const raw = String(method).trim();
  const cardMatch = raw.match(/^Card\s*\((.+)\)$/i);
  if (cardMatch) {
    return lang === 'vi' ? `Thẻ (${cardMatch[1]})` : raw;
  }
  const walletMatch = raw.match(/^e-Wallet\s*\((.+)\)$/i);
  if (walletMatch) {
    return lang === 'vi' ? `Ví điện tử (${walletMatch[1]})` : raw;
  }
  return translateEnumValue('paymentMethod', raw, lang, options);
}

export function translateCategoryValue(
  category: string | null | undefined,
  lang: SupportedLanguage,
  options?: UnknownFallbackOptions
): string {
  return translateEnumValue('category', category, lang, options);
}

function containsVietnameseDiacritics(value: string): boolean {
  return /[àáạảãâầấậẩẫăằắặẳẵèéẹẻẽêềếệểễìíịỉĩòóọỏõôồốộổỗơờớợởỡùúụủũưừứựửữỳýỵỷỹđÀÁẠẢÃÂẦẤẬẨẪĂẰẮẶẲẴÈÉẸẺẼÊỀẾỆỂỄÌÍỊỈĨÒÓỌỎÕÔỒỐỘỔỖƠỜỚỢỞỠÙÚỤỦŨƯỪỨỰỬỮỲÝỴỶỸĐ]/.test(
    value
  );
}

export function translateDishNameValue(
  dishName: string | null | undefined,
  lang: SupportedLanguage,
  options?: UnknownFallbackOptions
): string {
  if (dishName === null || dishName === undefined || String(dishName).trim() === '') {
    return options?.emptyPlaceholder ?? '—';
  }
  const raw = String(dishName).trim();
  const found = findInDictionary(DISH_NAME_MAPPINGS, raw);
  if (found) return found[lang];

  // Handle seeded/imported bilingual format: "English Name (Vietnamese Name)"
  const parenMatch = raw.match(/^(.+?)\s*\(([^()]+)\)$/);
  if (parenMatch) {
    const outerPart = parenMatch[1].trim();
    const innerPart = parenMatch[2].trim();
    const isNonBilingualQualifier =
      /^(x\d+|\d+\s*pcs|pre-cut|can\s+\d+g|size\s+[\d/]+)$/i.test(innerPart) ||
      Boolean(findInDictionary(MODIFIER_MAPPINGS, innerPart));

    if (!isNonBilingualQualifier) {
      const outerMatch = findInDictionary(DISH_NAME_MAPPINGS, outerPart);
      if (outerMatch) return outerMatch[lang];

      const innerMatch = findInDictionary(DISH_NAME_MAPPINGS, innerPart);
      if (innerMatch) return innerMatch[lang];

      // Return only the matching half cleanly without mixing English and Vietnamese
      if (lang === 'en') {
        return !containsVietnameseDiacritics(outerPart)
          ? outerPart
          : applyUnknownFallback('dishName', raw, lang, options);
      }
      return innerPart;
    }
  }

  return applyUnknownFallback('dishName', raw, lang, options);
}

export function translateDishDescriptionValue(
  description: string | null | undefined,
  lang: SupportedLanguage,
  options?: UnknownFallbackOptions
): string {
  if (description === null || description === undefined || String(description).trim() === '') {
    return options?.emptyPlaceholder ?? '';
  }
  const raw = String(description).trim();
  const found = findInDictionary(DISH_DESCRIPTION_MAPPINGS, raw);
  if (found) return found[lang];
  return applyUnknownFallback('dishDescription', raw, lang, options);
}

export function translateInventoryItemValue(
  itemName: string | null | undefined,
  lang: SupportedLanguage,
  options?: UnknownFallbackOptions
): string {
  if (itemName === null || itemName === undefined || String(itemName).trim() === '') {
    return options?.emptyPlaceholder ?? '—';
  }
  const raw = String(itemName).trim();
  const found = findInDictionary(INVENTORY_ITEM_MAPPINGS, raw);
  if (found) return found[lang];
  return applyUnknownFallback('inventoryItem', raw, lang, options);
}

export function translateUnitValue(
  unit: string | null | undefined,
  lang: SupportedLanguage,
  options?: UnknownFallbackOptions
): string {
  return translateEnumValue('unit', unit, lang, options);
}

export function translateStationValue(
  station: string | null | undefined,
  lang: SupportedLanguage,
  options?: UnknownFallbackOptions
): string {
  if (station === null || station === undefined || String(station).trim() === '') {
    return options?.emptyPlaceholder ?? '—';
  }
  const raw = String(station).trim();
  const found = findInDictionary(STATION_MAPPINGS, raw);
  if (found) return found[lang];
  return applyUnknownFallback('station', raw, lang, options);
}

export function translateModifierValue(
  modifier: string | null | undefined,
  lang: SupportedLanguage,
  options?: UnknownFallbackOptions
): string {
  if (modifier === null || modifier === undefined || String(modifier).trim() === '') {
    return options?.emptyPlaceholder ?? '';
  }
  const raw = String(modifier).trim();

  // Pattern: [RE-FIRE: <reason>] <optional original modifier>
  const refireMatch = raw.match(/^\[RE-FIRE:\s*([^\]]+)\](?:\s+(.*))?$/i);
  if (refireMatch) {
    const reasonText = translateBackendTextValue(refireMatch[1].trim(), lang, options);
    const trailingMod = refireMatch[2]?.trim()
      ? ` ${translateModifierValue(refireMatch[2].trim(), lang, options)}`
      : '';
    const prefix = lang === 'vi' ? 'NẤU LẠI' : 'RE-FIRE';
    return `[${prefix}: ${reasonText}]${trailingMod}`;
  }

  const found = findInDictionary(MODIFIER_MAPPINGS, raw);
  if (found) return found[lang];
  return applyUnknownFallback('modifier', raw, lang, options);
}

export function translatePermissionValue(
  code: string | null | undefined,
  lang: SupportedLanguage,
  field: 'name' | 'description' = 'name',
  _fallbackText?: string,
  options?: UnknownFallbackOptions
): string {
  if (!code || String(code).trim() === '') {
    return options?.emptyPlaceholder ?? '—';
  }
  const normalized = code.trim().toUpperCase();
  const entry = PERMISSION_MAPPINGS[normalized];
  if (entry) return entry[field][lang];
  return applyUnknownFallback(`permission.${field}`, code, lang, options);
}

export function translateAuditActionValue(
  action: string | null | undefined,
  lang: SupportedLanguage,
  options?: UnknownFallbackOptions
): string {
  return translateEnumValue('auditAction', action, lang, options);
}

export function translateAreaOrFloorValue(
  value: string | null | undefined,
  lang: SupportedLanguage,
  options?: UnknownFallbackOptions
): string {
  if (value === null || value === undefined || String(value).trim() === '') {
    return options?.emptyPlaceholder ?? '—';
  }
  const raw = String(value).trim();
  const found = findInDictionary(AREA_MAPPINGS, raw);
  if (found) return found[lang];

  const floorMatch = raw.match(/^Floor\s+(\d+)$/i);
  if (floorMatch) {
    return lang === 'vi' ? `Tầng ${floorMatch[1]}` : `Floor ${floorMatch[1]}`;
  }

  const tableMatch = raw.match(/^Table\s+(.+)$/i);
  if (tableMatch) {
    return lang === 'vi' ? `Bàn ${tableMatch[1]}` : `Table ${tableMatch[1]}`;
  }

  // Canonical short table codes: T01..T99 and TBL-01..TBL-99
  const shortTableMatch = raw.match(/^(?:TBL-|T)(\d{1,2})$/i);
  if (shortTableMatch) {
    const num = shortTableMatch[1].padStart(2, '0');
    return lang === 'vi' ? `Bàn ${num}` : `Table ${num}`;
  }

  const takMatch = raw.match(/^TAK-(\d{1,2})$/i);
  if (takMatch) {
    const num = takMatch[1].padStart(2, '0');
    return lang === 'vi' ? `Mang đi #${num}` : `Takeaway #${num}`;
  }

  const patioMatch = raw.match(/^Patio\s+(.+)$/i);
  if (patioMatch) {
    return lang === 'vi' ? `Sân vườn ${patioMatch[1]}` : `Patio ${patioMatch[1]}`;
  }

  const suiteMatch = raw.match(/^Suite\s+(.+)$/i);
  if (suiteMatch) {
    return lang === 'vi' ? `Phòng VIP ${suiteMatch[1]}` : `Suite ${suiteMatch[1]}`;
  }

  const shortPatioMatch = raw.match(/^P(\d{1,2})$/i);
  if (shortPatioMatch) {
    const num = shortPatioMatch[1].padStart(2, '0');
    return lang === 'vi' ? `Sân vườn P${num}` : `Patio P${num}`;
  }

  const shortVipMatch = raw.match(/^V(\d{1,2})$/i);
  if (shortVipMatch) {
    const num = shortVipMatch[1].padStart(2, '0');
    return lang === 'vi' ? `Phòng VIP V${num}` : `VIP Suite V${num}`;
  }

  const vipSuiteMatch = raw.match(/^VIP\s+Suite\s+(.+)$/i);
  if (vipSuiteMatch) {
    return lang === 'vi' ? `Phòng VIP ${vipSuiteMatch[1]}` : `VIP Suite ${vipSuiteMatch[1]}`;
  }

  const takeawayMatch = raw.match(/^Takeaway\s+#?(.+)$/i);
  if (takeawayMatch) {
    return lang === 'vi' ? `Mang đi #${takeawayMatch[1]}` : `Takeaway #${takeawayMatch[1]}`;
  }

  return applyUnknownFallback('area', raw, lang, options);
}

export function translateBackendTextValue(
  text: string | null | undefined,
  lang: SupportedLanguage,
  options?: UnknownFallbackOptions
): string {
  if (text === null || text === undefined || String(text).trim() === '') {
    return options?.emptyPlaceholder ?? '';
  }
  const raw = String(text).trim();

  const recommendationCategoryMatch = raw.match(/^Popular in (.+), a category you have ordered before$/i);
  if (recommendationCategoryMatch) {
    const category = translateCategoryValue(recommendationCategoryMatch[1], lang);
    return lang === 'vi'
      ? `Phổ biến trong danh mục ${category} mà bạn đã từng gọi món`
      : `Popular in ${category}, a category you have ordered before`;
  }
  if (raw === 'Popular with customers based on completed menu item sales') {
    return lang === 'vi'
      ? 'Món ăn được nhiều khách ưa chuộng dựa trên dữ liệu bán hàng'
      : raw;
  }

  const exact =
    findInDictionary(BACKEND_TEXT_MAPPINGS, raw) ||
    findInDictionary(PROMOTION_DESCRIPTION_MAPPINGS, raw) ||
    findInDictionary(APPROVAL_TYPE_MAPPINGS, raw) ||
    findInDictionary(APPROVAL_CATEGORY_MAPPINGS, raw) ||
    findInDictionary(ENTITY_NAME_MAPPINGS, raw);
  if (exact) return exact[lang];

  // Discount detail patterns on receipts & history
  const cappedComboMatch = raw.match(/^(.+?)\s*\((\d+%)\)\s*\+\s*([A-Z0-9_-]+)\s*\((\d+%)\)\s*\[Capped\s*40%\]$/i);
  if (cappedComboMatch) {
    const [, tier, pct1, code, pct2] = cappedComboMatch;
    const tierLabel = translateEnumValue('tier', tier, lang);
    return lang === 'vi'
      ? `${tierLabel} (${pct1}) + ${code} (${pct2}) [Giới hạn tối đa 40%]`
      : `${tierLabel} (${pct1}) + ${code} (${pct2}) [Capped 40%]`;
  }
  const memberDiscMatch = raw.match(/^(.+?)\s+Member\s*\((\d+%)\)$/i);
  if (memberDiscMatch) {
    const tierLabel = translateEnumValue('tier', memberDiscMatch[1], lang);
    return lang === 'vi'
      ? `Thành viên ${tierLabel} (${memberDiscMatch[2]})`
      : `${tierLabel} Member (${memberDiscMatch[2]})`;
  }
  const voucherDiscMatch = raw.match(/^([A-Z0-9_-]+)\s+Voucher\s*\((\d+%)\)$/i);
  if (voucherDiscMatch) {
    return lang === 'vi'
      ? `Mã ${voucherDiscMatch[1]} (${voucherDiscMatch[2]})`
      : `${voucherDiscMatch[1]} Voucher (${voucherDiscMatch[2]})`;
  }
  const codePctMatch = raw.match(/^([A-Z0-9_-]+)\s*\((\d+%)\)$/);
  if (codePctMatch) {
    return lang === 'vi' ? `Mã ${codePctMatch[1]} (${codePctMatch[2]})` : raw;
  }

  // Pattern: Active Dine-In (<amount> VND)
  const activeDineInMatch = raw.match(/^Active Dine-In\s*\((.+)\)$/i);
  if (activeDineInMatch) {
    if (lang === 'vi') {
      const inner = activeDineInMatch[1].replace(/\bVND\b/gi, '₫').replace(/(\d),(\d{3})/g, '$1.$2');
      return `Đang phục vụ tại bàn (${inner})`;
    }
    return raw;
  }

  // Pattern: Cooking (<N>m)
  const cookingMinMatch = raw.match(/^Cooking\s*\((\d+)m\)$/i);
  if (cookingMinMatch) {
    return lang === 'vi' ? `Đang nấu (${cookingMinMatch[1]} phút)` : raw;
  }

  // Pattern: Res: <time> (<N> Guests)
  const resNoteMatch = raw.match(/^Res:\s*(\S+)\s*\((\d+)\s+Guests?\)$/i);
  if (resNoteMatch) {
    return lang === 'vi'
      ? `Đặt trước: ${resNoteMatch[1]} (${resNoteMatch[2]} khách)`
      : raw;
  }

  // Pattern: POS Terminal escalation dispatched at <time>. Awaiting Manager authorization.
  const posEscMatch = raw.match(/^POS Terminal escalation dispatched at ([^.]+)\.\s*Awaiting Manager authorization\.$/i);
  if (posEscMatch) {
    return lang === 'vi'
      ? `Yêu cầu chuyển cấp từ quầy thu ngân lúc ${posEscMatch[1]}. Đang chờ Quản lý phê duyệt.`
      : raw;
  }

  // Pattern: Settled bill for <tableId> (<amount> VND via <method>)
  const settledLogMatch = raw.match(/^Settled bill for\s+(.+?)\s*\((.+?)\s+via\s+(.+)\)$/i);
  if (settledLogMatch) {
    if (lang === 'vi') {
      const tbl = translateAreaOrFloorValue(settledLogMatch[1], 'vi');
      const amt = settledLogMatch[2].replace(/\bVND\b/gi, '₫').replace(/(\d),(\d{3})/g, '$1.$2');
      const method = translatePaymentMethodValue(settledLogMatch[3], 'vi');
      return `Thanh toán hóa đơn cho ${tbl} (${amt} qua ${method})`;
    }
    return raw;
  }

  // Pattern: Suspended Staff ID: <id> (<name>)
  const suspendLogMatch = raw.match(/^Suspended Staff ID:\s*(.+?)\s*\((.+)\)$/i);
  if (suspendLogMatch) {
    return lang === 'vi'
      ? `Đã tạm khóa mã nhân viên: ${suspendLogMatch[1]} (${suspendLogMatch[2]})`
      : raw;
  }

  // Pattern: Approved <type> (<title>) | Urgency: <u> | Notes: <n>
  const approvedLogMatch = raw.match(/^Approved\s+(.+?)\s*\((.+?)\)\s*\|\s*Urgency:\s*(.+?)\s*\|\s*Notes:\s*(.+)$/i);
  if (approvedLogMatch) {
    if (lang === 'vi') {
      const typeLabel = translateBackendTextValue(approvedLogMatch[1], 'vi');
      const urgencyLabel = translateStatusValue(approvedLogMatch[3], 'vi', 'recommendationPriority');
      const noteLabel = translateBackendTextValue(approvedLogMatch[4], 'vi');
      return `Đã duyệt ${typeLabel} (${approvedLogMatch[2]}) | Mức khẩn cấp: ${urgencyLabel} | Ghi chú: ${noteLabel}`;
    }
    return raw;
  }

  // Pattern: Rejected <type> (<title>) | Notes: <n>
  const rejectedLogMatch = raw.match(/^Rejected\s+(.+?)\s*\((.+?)\)\s*\|\s*Notes:\s*(.+)$/i);
  if (rejectedLogMatch) {
    if (lang === 'vi') {
      const typeLabel = translateBackendTextValue(rejectedLogMatch[1], 'vi');
      const noteLabel = translateBackendTextValue(rejectedLogMatch[3], 'vi');
      return `Đã từ chối ${typeLabel} (${rejectedLogMatch[2]}) | Ghi chú: ${noteLabel}`;
    }
    return raw;
  }

  // Pattern: Ticket #<id> - <dish> | Reason: <r> | Waste loss: <c> | Refire: Yes/No | Notes: <n>
  const spoilageLogMatch = raw.match(
    /^Ticket #([^\s]+)\s*-\s*(.+?)\s*\|\s*Reason:\s*(.+?)\s*\|\s*Waste loss:\s*(.+?)\s*\|\s*Refire:\s*(Yes|No)\s*\|\s*Notes:\s*(.+)$/i
  );
  if (spoilageLogMatch) {
    if (lang === 'vi') {
      const dishLabel = translateDishNameValue(spoilageLogMatch[2], 'vi');
      const reasonLabel = translateBackendTextValue(spoilageLogMatch[3], 'vi');
      const lossLabel = spoilageLogMatch[4].replace(/\bVND\b/gi, '₫').replace(/(\d),(\d{3})/g, '$1.$2');
      const refireLabel = spoilageLogMatch[5].toLowerCase() === 'yes' ? 'Có' : 'Không';
      const notesLabel = translateBackendTextValue(spoilageLogMatch[6], 'vi');
      return `Phiếu #${spoilageLogMatch[1]} - ${dishLabel} | Lý do: ${reasonLabel} | Thiệt hại: ${lossLabel} | Nấu lại: ${refireLabel} | Ghi chú: ${notesLabel}`;
    }
    return raw;
  }

  // Pattern: dynamic Backend restock alerts from AnalyticsService.getRecommendations()
  const restockTitleMatch = raw.match(/^Restock\s+(.+?)\s+immediately$/i);
  if (restockTitleMatch) {
    const ingName = translateInventoryItemValue(restockTitleMatch[1], lang, options);
    return lang === 'vi'
      ? `Nhập bổ sung ${ingName} ngay lập tức`
      : `Restock ${ingName} immediately`;
  }

  const restockDescMatch = raw.match(
    /^Stock \(([\d.]+)\s+([^)]+)\) is below Safety Stock \(([\d.]+)\s+([^)]+)\) & ROP \(([\d.]+)\s+([^)]+)\)\. Recommended purchase order:\s*([\d.]+)\s+(.+?)\.?$/i
  );
  if (restockDescMatch) {
    const [, cur, u1, safety, u2, rop, u3, orderQty, u4] = restockDescMatch;
    if (lang === 'vi') {
      return `Tồn kho (${cur} ${translateUnitValue(u1, 'vi')}) đang dưới mức an toàn (${safety} ${translateUnitValue(u2, 'vi')}) & điểm đặt hàng lại (${rop} ${translateUnitValue(u3, 'vi')}). Đề xuất đặt mua: ${orderQty} ${translateUnitValue(u4, 'vi')}.`;
    }
    return raw;
  }

  // Pattern: dynamic Backend stock depletion anomaly from AnalyticsService.runAnomalyScan()
  const depletionMatch = raw.match(
    /^Severe stock depletion detected for\s+(.+?):\s*current stock\s+([\d.-]+)\s+([^\s]+)\s+vs threshold\s+([\d.-]+)\s+([^\s]+)$/i
  );
  if (depletionMatch) {
    const [, ing, cur, u1, thr, u2] = depletionMatch;
    const ingLabel = translateInventoryItemValue(ing, lang, options);
    if (lang === 'vi') {
      return `Phát hiện thiếu hụt tồn kho nghiêm trọng cho ${ingLabel}: tồn hiện tại ${cur} ${translateUnitValue(u1, 'vi')} so với ngưỡng ${thr} ${translateUnitValue(u2, 'vi')}`;
    }
    return `Severe stock depletion detected for ${ingLabel}: current stock ${cur} ${u1} vs threshold ${thr} ${u2}`;
  }

  const spoilageMatch = raw.match(
    /^Elevated spoilage movement for\s+(.+?):\s*([\d.-]+)\s*(.*)$/i
  );
  if (spoilageMatch) {
    const [, ing, qty, unit] = spoilageMatch;
    const ingLabel = translateInventoryItemValue(ing, lang, options);
    const unitLabel = unit ? ` ${translateUnitValue(unit, lang)}` : '';
    if (lang === 'vi') {
      return `Phát hiện hao hụt tăng cao cho ${ingLabel}: ${qty}${unitLabel}`.trim();
    }
    return `Elevated spoilage movement for ${ingLabel}: ${qty}${unitLabel}`.trim();
  }

  // Pattern: ML Recommendation Engine dynamic safety stock restock note
  const mlRestockDescMatch = raw.match(
    /^Stock \(([\d.]+)\s+([^)]+)\) is below Safety Stock \(([\d.]+)\s+([^)]+)\)\.\s*Recommended purchase order:\s*\+?([\d.]+)\s+(.+?)\.?$/i
  );
  if (mlRestockDescMatch) {
    const [, cur, u1, safety, u2, orderQty, u4] = mlRestockDescMatch;
    if (lang === 'vi') {
      return `Tồn kho (${cur} ${translateUnitValue(u1, 'vi')}) đang dưới mức Tồn an toàn (${safety} ${translateUnitValue(u2, 'vi')}). Đề xuất đặt mua: +${orderQty} ${translateUnitValue(u4, 'vi')}.`;
    }
    return raw;
  }

  // Pattern: ML Demand prep capacity rule
  const prepCapTitleMatch = raw.match(/^Increase prep capacity for top-selling\s+(.+)$/i);
  if (prepCapTitleMatch) {
    const dishLabel = translateDishNameValue(prepCapTitleMatch[1], lang, options);
    return lang === 'vi'
      ? `Tăng công suất sơ chế cho món bán chạy: ${dishLabel}`
      : `Increase prep capacity for top-selling ${dishLabel}`;
  }

  const prepCapDescMatch = raw.match(
    /^(.+?)\s+reached\s+(\d+)\s+portions sold\s+\(~([\d.]+)\/day\)\.\s*Pre-batch mise-en-place\s*\+(\d+%)\s*before weekend dinner service\.?$/i
  );
  if (prepCapDescMatch) {
    const [, dish, totalSold, velocity, boost] = prepCapDescMatch;
    const dishLabel = translateDishNameValue(dish, lang, options);
    if (lang === 'vi') {
      return `${dishLabel} đã đạt ${totalSold} phần bán ra (~${velocity} phần/ngày). Cần sơ chế trước +${boost} trước ca tối cuối tuần.`;
    }
    return `${dishLabel} reached ${totalSold} portions sold (~${velocity}/day). Pre-batch mise-en-place +${boost} before weekend dinner service.`;
  }

  // Pattern: ML Profitability margin review rule
  const marginTitleMatch = raw.match(/^Review margin & menu pricing for\s+(.+)$/i);
  if (marginTitleMatch) {
    const dishLabel = translateDishNameValue(marginTitleMatch[1], lang, options);
    return lang === 'vi'
      ? `Rà soát biên lợi nhuận & giá bán cho ${dishLabel}`
      : `Review margin & menu pricing for ${dishLabel}`;
  }

  const marginDescMatch = raw.match(
    /^Current gross margin is\s+(\d+)%\s+\(target\s*>=\s*(\d+)%\)\.\s*Consider\s*\+(\d+%)\s*price adjustment or portion cost audit\.?$/i
  );
  if (marginDescMatch) {
    const [, marginPct, targetPct, inc] = marginDescMatch;
    if (lang === 'vi') {
      return `Biên lợi nhuận gộp hiện tại là ${marginPct}% (mục tiêu ≥ ${targetPct}%). Cân nhắc điều chỉnh giá +${inc} hoặc kiểm tra định mức giá vốn.`;
    }
    return raw;
  }

  // Pattern: ML Anomaly investigation rule
  if (/^Audit open stock variance & wastage anomaly$/i.test(raw)) {
    return lang === 'vi'
      ? 'Kiểm kê chênh lệch tồn kho & bất thường hao hụt đang mở'
      : 'Audit open stock variance & wastage anomaly';
  }

  const openAnomalyDescMatch = raw.match(
    /^(\d+)\s+open operational anomaly alert\(s\) require shift audit and variance reconciliation\.?$/i
  );
  if (openAnomalyDescMatch) {
    const count = openAnomalyDescMatch[1];
    return lang === 'vi'
      ? `Có ${count} cảnh báo bất thường vận hành đang mở cần đối soát chênh lệch theo ca.`
      : raw;
  }

  // Pattern: ML Anomaly Detector ingredient & revenue variance alerts
  const usageAnomalyMatch = raw.match(
    /^Abnormal ingredient usage for\s+(.+?):\s*observed\s+([\d.-]+)\s+([^\s]+)\s+vs BOM expected\s+([\d.-]+)\s+([^\s]+)$/i
  );
  if (usageAnomalyMatch) {
    const [, ing, obs, u1, exp, u2] = usageAnomalyMatch;
    const ingLabel = translateInventoryItemValue(ing, lang, options);
    if (lang === 'vi') {
      return `Tiêu hao nguyên liệu bất thường cho ${ingLabel}: thực tế ${obs} ${translateUnitValue(u1, 'vi')} so với định mức BOM ${exp} ${translateUnitValue(u2, 'vi')}`;
    }
    return `Abnormal ingredient usage for ${ingLabel}: observed ${obs} ${u1} vs BOM expected ${exp} ${u2}`;
  }

  const revAnomalyMatch = raw.match(
    /^Daily revenue variance spike on\s+([\d-]+):\s*observed\s+([\d.-]+)\s+VND\s+vs expected\s+([\d.-]+)\s+VND$/i
  );
  if (revAnomalyMatch) {
    const [, dateStr, obs, exp] = revAnomalyMatch;
    if (lang === 'vi') {
      return `Biến động doanh thu ngày bất thường (${dateStr}): thực tế ${Number(obs).toLocaleString('vi-VN')} đ so với kỳ vọng ${Number(exp).toLocaleString('vi-VN')} đ`;
    }
    return `Daily revenue variance spike on ${dateStr}: observed ${Number(obs).toLocaleString('en-US')} VND vs expected ${Number(exp).toLocaleString('en-US')} VND`;
  }

  // Pattern: Void Dish: <dish> (<table>)
  const voidDishTitleMatch = raw.match(/^Void Dish:\s*(.+?)\s*\((.+)\)$/i);
  if (voidDishTitleMatch) {
    if (lang === 'vi') {
      return `Hủy món: ${translateDishNameValue(voidDishTitleMatch[1], 'vi')} (${translateAreaOrFloorValue(voidDishTitleMatch[2], 'vi')})`;
    }
    return raw;
  }

  // Pattern: Discount Override (<table>)
  const discountOverrideTitleMatch = raw.match(/^Discount Override\s*\((.+)\)$/i);
  if (discountOverrideTitleMatch) {
    if (lang === 'vi') {
      return `Vượt trần giảm giá (${translateAreaOrFloorValue(discountOverrideTitleMatch[1], 'vi')})`;
    }
    return raw;
  }

  // Pattern: <reason>. Additional details: <notes>
  const additionalDetailsMatch = raw.match(/^(.+?)\.\s*Additional details:\s*(.+)$/i);
  if (additionalDetailsMatch) {
    if (lang === 'vi') {
      const reasonLabel = translateBackendTextValue(additionalDetailsMatch[1], 'vi');
      return `${reasonLabel}. Chi tiết bổ sung: ${additionalDetailsMatch[2]}`;
    }
    return raw;
  }

  // Pattern: <reason>. Dispatched from POS Terminal 01 by Cashier Mai Le.
  const dispatchedPosMatch = raw.match(/^(.+?)\.\s*Dispatched from POS Terminal 01 by Cashier Mai Le\.?$/i);
  if (dispatchedPosMatch) {
    if (lang === 'vi') {
      const reasonLabel = translateBackendTextValue(dispatchedPosMatch[1], 'vi');
      return `${reasonLabel}. Gửi từ máy thu ngân POS 01 bởi Thu ngân Mai Le.`;
    }
    return raw;
  }

  // Pattern: <time> (GPS Verified) / <time> (Wi-Fi Verified) / <name> (Manager)
  const gpsMatch = raw.match(/^(\d{1,2}:\d{2})\s*\(GPS Verified\)$/i);
  if (gpsMatch) {
    return lang === 'vi' ? `${gpsMatch[1]} (Xác thực GPS)` : raw;
  }
  const wifiMatch = raw.match(/^(\d{1,2}:\d{2})\s*\(Wi-Fi Verified\)$/i);
  if (wifiMatch) {
    return lang === 'vi' ? `${wifiMatch[1]} (Xác thực Wi-Fi)` : raw;
  }
  const mgrParenMatch = raw.match(/^(.+?)\s*\(Manager\)$/i);
  if (mgrParenMatch) {
    return lang === 'vi' ? `${mgrParenMatch[1]} (Quản lý)` : raw;
  }

  // Pattern: Reviewed by Manager (<status>)
  const reviewedByMgrMatch = raw.match(/^Reviewed by Manager\s*\((.+)\)$/i);
  if (reviewedByMgrMatch) {
    if (lang === 'vi') {
      return `Quản lý đã duyệt (${translateStatusValue(reviewedByMgrMatch[1], 'vi', 'leaveStatus')})`;
    }
    return raw;
  }

  // Exact fallback mappings for Manager Portal mock data, approvals, forecast, and BOM
  const MANAGER_TEXT_DICT: Record<string, BilingualLabel> = {
    'Morning Shift Completed': { en: 'Morning Shift Completed', vi: 'Đã hoàn thành ca sáng' },
    'ARIMA / Prophet Baseline (7-Day Inference)': {
      en: 'ARIMA / Prophet Baseline (7-Day Inference)',
      vi: 'Mô hình nền ARIMA / Prophet (Dự báo 7 ngày)',
    },
    'Saturday Floor Staff Schedule': {
      en: 'Saturday Floor Staff Schedule',
      vi: 'Lịch bố trí nhân viên phục vụ Thứ Bảy',
    },
    'Predicted Covers: 75 tables (+35% vs weekday). Required Floor Staff: 6 Waiters (Schedule 2 extra).': {
      en: 'Predicted Covers: 75 tables (+35% vs weekday). Required Floor Staff: 6 Waiters (Schedule 2 extra).',
      vi: 'Dự báo công suất: 75 bàn (+35% so với ngày thường). Cần: 6 nhân viên phục vụ (Bố trí thêm 2 người).',
    },
    'Critical Prep Requisition': {
      en: 'Critical Prep Requisition',
      vi: 'Đề xuất nhập kho khẩn cấp',
    },
    'Order 15 kg Fresh Ribeye Beef & 20 kg Tiger Prawns by Friday 14:00 to prevent stockout.': {
      en: 'Order 15 kg Fresh Ribeye Beef & 20 kg Tiger Prawns by Friday 14:00 to prevent stockout.',
      vi: 'Đặt 15 kg Thăn ngoại bò Mỹ & 20 kg Tôm sú trước 14:00 Thứ Sáu để tránh đứt hàng.',
    },
    'ribeye.jpg (Cloudinary Hosted)': {
      en: 'ribeye.jpg (Cloudinary Hosted)',
      vi: 'ribeye.jpg (Lưu trữ Cloudinary)',
    },
    'Customer requested cancellation prior to cooking due to seafood allergy': {
      en: 'Customer requested cancellation prior to cooking due to seafood allergy',
      vi: 'Khách yêu cầu hủy trước khi chế biến do dị ứng hải sản',
    },
    'Order #ORD-1045. Kitchen confirmed cooking has not started (Status: Pending, not moved to Cooking). Zero ingredient waste incurred.': {
      en: 'Order #ORD-1045. Kitchen confirmed cooking has not started (Status: Pending, not moved to Cooking). Zero ingredient waste incurred.',
      vi: 'Đơn #ORD-1045. Bếp xác nhận chưa bắt đầu chế biến (Trạng thái: Đang chờ). Không phát sinh hao hụt nguyên liệu.',
    },
    'VIP Discount Override 45% (Exceeds 40% Policy Cap)': {
      en: 'VIP Discount Override 45% (Exceeds 40% Policy Cap)',
      vi: 'Vượt trần giảm giá VIP 45% (Vượt mức tối đa 40%)',
    },
    'VIP Diamond guest presenting Restaurant Owner invitation letter': {
      en: 'VIP Diamond guest presenting Restaurant Owner invitation letter',
      vi: 'Khách VIP Kim Cương xuất trình thư mời của Chủ nhà hàng',
    },
    'Preliminary bill: 3,250,000 VND. Per PRD Rule 7, default discount cap is 40%. Requires Manager passcode override to release POS checkout.': {
      en: 'Preliminary bill: 3,250,000 VND. Per PRD Rule 7, default discount cap is 40%. Requires Manager passcode override to release POS checkout.',
      vi: 'Hóa đơn tạm tính: 3.250.000 ₫. Theo quy định PRD mục 7, trần giảm giá mặc định là 40%. Cần Quản lý nhập mã mở khóa thanh toán.',
    },
    'Urgent Order: 15kg Ribeye Beef (Inventory at 2.1kg Critical)': {
      en: 'Urgent Order: 15kg Ribeye Beef (Inventory at 2.1kg Critical)',
      vi: 'Đặt hàng gấp: 15kg Thăn bò Ribeye (Tồn kho chỉ còn 2,1kg ở mức nguy cấp)',
    },
    'Stock depleted to 2.1kg (safety buffer: 5.0kg); 3 banquet dinner tables booked tonight': {
      en: 'Stock depleted to 2.1kg (safety buffer: 5.0kg); 3 banquet dinner tables booked tonight',
      vi: 'Tồn kho giảm còn 2,1kg (ngưỡng an toàn: 5,0kg); có 3 bàn tiệc đặt tối nay',
    },
    'Supplier requires approval before 19:00 for express delivery dispatch by 19:45.': {
      en: 'Supplier requires approval before 19:00 for express delivery dispatch by 19:45.',
      vi: 'Nhà cung cấp cần xác nhận trước 19:00 để giao hỏa tốc kịp 19:45.',
    },
    'Evening Shift Swap: Minh Tuan Tran & Van B': {
      en: 'Evening Shift Swap: Minh Tuan Tran & Van B',
      vi: 'Đổi ca tối: Minh Tuan Tran & Van B',
    },
    'Urgent family emergency; Van B agreed to take over floor coverage': {
      en: 'Urgent family emergency; Van B agreed to take over floor coverage',
      vi: 'Có việc gia đình khẩn cấp; Van B đồng ý trực thay khu vực sảnh',
    },
    'Both employees meet role qualifications, within weekly hour limits, with zero schedule conflicts.': {
      en: 'Both employees meet role qualifications, within weekly hour limits, with zero schedule conflicts.',
      vi: 'Cả hai nhân viên đều đạt chuyên môn, trong giới hạn giờ công tuần và không trùng lịch.',
    },
    'Void 2x Avocado Smoothie (Table T02)': {
      en: 'Void 2x Avocado Smoothie (Table T02)',
      vi: 'Hủy 2x Sinh tố bơ (Bàn T02)',
    },
    'Bar station out of ripe avocados; guest switched to Iced Herbal Tea': {
      en: 'Bar station out of ripe avocados; guest switched to Iced Herbal Tea',
      vi: 'Quầy pha chế hết bơ chín; khách đổi sang Trà thảo mộc đá',
    },
    'Confirmed Bar station had not begun preparation.': {
      en: 'Confirmed Bar station had not begun preparation.',
      vi: 'Đã xác nhận quầy pha chế chưa bắt đầu pha.',
    },
    'Record Spoilage Write-off: 1.5kg Fresh Scallops': {
      en: 'Record Spoilage Write-off: 1.5kg Fresh Scallops',
      vi: 'Ghi nhận xuất hủy hao hụt: 1,5kg Sò điệp tươi',
    },
    'Chiller compartment 3 compressor malfunction during morning shift': {
      en: 'Chiller compartment 3 compressor malfunction during morning shift',
      vi: 'Hỏng máy nén ngăn mát số 3 trong ca sáng',
    },
    'Logged under FR-013 Spoilage Ledger; maintenance technician dispatched.': {
      en: 'Logged under FR-013 Spoilage Ledger; maintenance technician dispatched.',
      vi: 'Đã ghi sổ hao hụt FR-013; kỹ thuật viên bảo trì đã được điều động.',
    },
    'Family Discount Request 50% (Staff Relative)': {
      en: 'Family Discount Request 50% (Staff Relative)',
      vi: 'Yêu cầu giảm giá gia đình 50% (Người thân nhân viên)',
    },
    'Staff relative dining during lunch service': {
      en: 'Staff relative dining during lunch service',
      vi: 'Người thân nhân viên dùng bữa trong ca trưa',
    },
    'Restaurant policy caps staff relative discounts at 30%; instructed cashier to bill standard promo rate.': {
      en: 'Restaurant policy caps staff relative discounts at 30%; instructed cashier to bill standard promo rate.',
      vi: 'Chính sách nhà hàng giới hạn ưu đãi người thân ở mức 30%; đã hướng dẫn thu ngân áp mức khuyến mãi tiêu chuẩn.',
    },
    'Quick approved from dashboard': {
      en: 'Quick approved from dashboard',
      vi: 'Phê duyệt nhanh từ bảng điều khiển',
    },
    'Quick rejected by Manager': {
      en: 'Quick rejected by Manager',
      vi: 'Từ chối nhanh bởi Quản lý',
    },
    'Gross Profit (Revenue - COGS)': {
      en: 'Gross Profit (Revenue - COGS)',
      vi: 'Lợi nhuận gộp (Doanh thu − Giá vốn)',
    },
    '1.42 turn/table': {
      en: '1.42 turn/table',
      vi: '1,42 lượt/bàn',
    },
  };

  const mgrExact = findInDictionary(MANAGER_TEXT_DICT, raw);
  if (mgrExact) return mgrExact[lang];

  // Dynamic patterns for Financial Intelligence forecast periods, BOM ratios & mock datasets
  const weekCurrentMatch = raw.match(/^Week\s+(\d+)(?:\s*\(Current\))?$/i);
  if (weekCurrentMatch) {
    if (lang === 'vi') {
      return /\(Current\)/i.test(raw)
        ? `Tuần ${weekCurrentMatch[1]} (Hiện tại)`
        : `Tuần ${weekCurrentMatch[1]}`;
    }
    return raw;
  }

  const sepDayMatch = raw.match(/^Sep\s+(\d{1,2})\s*\((Mon|Tue|Wed|Thu|Fri|Sat|Sun)\)$/i);
  if (sepDayMatch) {
    if (lang === 'vi') {
      const dMap: Record<string, string> = {
        MON: 'T2', TUE: 'T3', WED: 'T4', THU: 'T5', FRI: 'T6', SAT: 'T7', SUN: 'CN',
      };
      return `${sepDayMatch[1]}/09 (${dMap[sepDayMatch[2].toUpperCase()] || sepDayMatch[2]})`;
    }
    return raw;
  }

  const sepShortMatch = raw.match(/^Sep\s+(\d{1,2})$/i);
  if (sepShortMatch) {
    return lang === 'vi' ? `${sepShortMatch[1]}/09` : raw;
  }

  const monthYearMatch = raw.match(/^(Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)\s+(\d{4})(?:\s*\((Actual\/Proj|Forecast)\))?$/i);
  if (monthYearMatch) {
    if (lang === 'vi') {
      const mMap: Record<string, string> = {
        APR: '04', MAY: '05', JUN: '06', JUL: '07', AUG: '08', SEP: '09', OCT: '10', NOV: '11', DEC: '12',
      };
      const tag = monthYearMatch[3]
        ? monthYearMatch[3].toLowerCase().includes('forecast')
          ? ' (Dự báo)'
          : ' (Thực tế/Ước tính)'
        : '';
      return `Th${mMap[monthYearMatch[1].toUpperCase()]}/${monthYearMatch[2]}${tag}`;
    }
    return raw;
  }

  const bomRatioMatch = raw.match(/^([\d.]+)\s+(\w+)\s+per\s+(\w+)$/i);
  if (bomRatioMatch) {
    if (lang === 'vi') {
      const u = translateUnitValue(bomRatioMatch[2], 'vi');
      const perUnit = bomRatioMatch[3].toLowerCase() === 'liter' ? 'lít' : 'phần';
      return `${bomRatioMatch[1]} ${u} / ${perUnit}`;
    }
    return raw;
  }

  const assocDishMatch = raw.match(/^(.+?)\s*\(([^)]+)\s*\/\s*portion\)$/i);
  if (assocDishMatch) {
    if (lang === 'vi') {
      return `${translateDishNameValue(assocDishMatch[1], 'vi')} (${assocDishMatch[2]} / phần)`;
    }
    return raw;
  }

  const FI_EXACT_DICT: Record<string, BilingualLabel> = {
    'September 2026': { en: 'September 2026', vi: 'Tháng 09/2026' },
    Monday: { en: 'Monday', vi: 'Thứ Hai' },
    Tuesday: { en: 'Tuesday', vi: 'Thứ Ba' },
    Wednesday: { en: 'Wednesday', vi: 'Thứ Tư' },
    Thursday: { en: 'Thursday', vi: 'Thứ Năm' },
    Friday: { en: 'Friday', vi: 'Thứ Sáu' },
    Saturday: { en: 'Saturday', vi: 'Thứ Bảy' },
    Sunday: { en: 'Sunday', vi: 'Chủ Nhật' },
    'Pre-portion spicy stock bases by Friday afternoon': {
      en: 'Pre-portion spicy stock bases by Friday afternoon',
      vi: 'Chia sẵn nước dùng lẩu cay trước chiều Thứ Sáu',
    },
    'Order 35kg additional aged ribeye loin before Thursday': {
      en: 'Order 35kg additional aged ribeye loin before Thursday',
      vi: 'Đặt thêm 35kg thăn bò ủ lạnh trước Thứ Năm',
    },
    'Skewers prep in morning shift': {
      en: 'Skewers prep in morning shift',
      vi: 'Xiên que chuẩn bị sẵn trong ca sáng',
    },
    'Secure fresh delivery on Friday and Sunday mornings': {
      en: 'Secure fresh delivery on Friday and Sunday mornings',
      vi: 'Đảm bảo nguồn giao cá tươi vào sáng Thứ Sáu và Chủ Nhật',
    },
    'Maintain automatic meat slicer buffer at 30kg': {
      en: 'Maintain automatic meat slicer buffer at 30kg',
      vi: 'Duy trì dự phòng thịt bò thái máy ở mức 30kg',
    },
    'Roll batch preparation during morning pantry shift': {
      en: 'Roll batch preparation during morning pantry shift',
      vi: 'Cuốn sẵn theo mẻ trong ca sáng tại bếp nguội',
    },
    'Cold brew 40L dispensers daily': {
      en: 'Cold brew 40L dispensers daily',
      vi: 'Ủ lạnh 40 lít trà thảo mộc mỗi ngày',
    },
    'Restrict procurement to strictly match reservations to avoid spoilage': {
      en: 'Restrict procurement to strictly match reservations to avoid spoilage',
      vi: 'Giới hạn nhập hàng sát với lượng đặt bàn để tránh hao hụt',
    },
    'Iced Herbal Tea (25g dry / 1L)': {
      en: 'Iced Herbal Tea (25g dry / 1L)',
      vi: 'Trà Thảo Mộc Ủ Lạnh (25g khô / 1L)',
    },
    'US Beef Slices Hotpot Plate (200g / portion)': {
      en: 'US Beef Slices Hotpot Plate (200g / portion)',
      vi: 'Thịt Bò Mỹ Nhúng Lẩu (200g / phần)',
    },
    'Dispatch PO immediately to Meat Co. (Require delivery before Friday 14:00)': {
      en: 'Dispatch PO immediately to Meat Co. (Require delivery before Friday 14:00)',
      vi: 'Gửi đơn đặt hàng ngay cho Meat Co. (Yêu cầu giao trước 14:00 Thứ Sáu)',
    },
    'Place daily fresh fish procurement order for Saturday morning intake': {
      en: 'Place daily fresh fish procurement order for Saturday morning intake',
      vi: 'Đặt đơn cá tươi theo ngày để nhập kho sáng Thứ Bảy',
    },
    'Replenish buffer for weekend hotpot demand spike': {
      en: 'Replenish buffer for weekend hotpot demand spike',
      vi: 'Bổ sung tồn dự phòng đón cao điểm lẩu cuối tuần',
    },
    'Halt replenishment. Trigger Chef Special promotional pairing to clear inventory before spoilage.': {
      en: 'Halt replenishment. Trigger Chef Special promotional pairing to clear inventory before spoilage.',
      vi: 'Ngưng nhập thêm. Kích hoạt combo ưu đãi Món Bếp trưởng để đẩy tồn trước khi hỏng.',
    },
    'Issue regular replenishment order': {
      en: 'Issue regular replenishment order',
      vi: 'Phát hành đơn nhập bổ sung định kỳ',
    },
    'Stock level healthy. Re-evaluate on next routine cycle.': {
      en: 'Stock level healthy. Re-evaluate on next routine cycle.',
      vi: 'Tồn kho an toàn. Đánh giá lại vào chu kỳ kiểm kê kế tiếp.',
    },
    'Adequate stock for 20+ service shifts.': {
      en: 'Adequate stock for 20+ service shifts.',
      vi: 'Đủ nguồn cung cho hơn 20 ca phục vụ.',
    },
    'Sudden Revenue Velocity Drop (-42% vs Forecast)': {
      en: 'Sudden Revenue Velocity Drop (-42% vs Forecast)',
      vi: 'Sụt giảm đột ngột tốc độ doanh thu (-42% so với dự báo)',
    },
    'Dinner Service (19:30 - 20:15)': {
      en: 'Dinner Service (19:30 - 20:15)',
      vi: 'Ca tối (19:30 - 20:15)',
    },
    '18,500,000 VND': { en: '18,500,000 VND', vi: '18.500.000 ₫' },
    '10,730,000 VND': { en: '10,730,000 VND', vi: '10.730.000 ₫' },
    'Unexpected 42% revenue contraction during peak service window. Kitchen ticket generation stalled at 19:40 due to local POS network switch disconnect. Reconnected at 20:10.': {
      en: 'Unexpected 42% revenue contraction during peak service window. Kitchen ticket generation stalled at 19:40 due to local POS network switch disconnect. Reconnected at 20:10.',
      vi: 'Doanh thu giảm bất thường 42% trong khung giờ cao điểm. Hệ thống phát phiếu bếp bị gián đoạn lúc 19:40 do mất kết nối bộ chia mạng POS nội bộ, đã khôi phục lúc 20:10.',
    },
    'LAN hardware switch transient failure at FOH terminal desk.': {
      en: 'LAN hardware switch transient failure at FOH terminal desk.',
      vi: 'Lỗi tạm thời bộ chia mạng LAN tại quầy thu ngân tiền sảnh.',
    },
    'Schedule IT hardware inspection; ensure backup Wi-Fi failover is activated.': {
      en: 'Schedule IT hardware inspection; ensure backup Wi-Fi failover is activated.',
      vi: 'Lên lịch kiểm tra phần cứng IT; đảm bảo bật chế độ Wi-Fi dự phòng tự động.',
    },
    'High Ribeye Waste Variance (Theoretical vs Actual +3.4kg)': {
      en: 'High Ribeye Waste Variance (Theoretical vs Actual +3.4kg)',
      vi: 'Chênh lệch hao hụt Thăn bò Ribeye cao (Lý thuyết so với Thực tế +3,4kg)',
    },
    'US Choice Ribeye Beef (SKU-BEEF-001)': {
      en: 'US Choice Ribeye Beef (SKU-BEEF-001)',
      vi: 'Thăn ngoại bò Mỹ Choice (SKU-BEEF-001)',
    },
    '12.0 kg theoretical consumption': { en: '12.0 kg theoretical consumption', vi: '12,0 kg định mức lý thuyết' },
    '15.4 kg depleted from walk-in': { en: '15.4 kg depleted from walk-in', vi: '15,4 kg xuất thực tế từ kho lạnh' },
    'Recipe BOM specifies 300g per portion (40 steaks sold = 12.0kg theoretical). Inventory ledger recorded 15.4kg consumption. 3.4kg excess unbilled portioning or trimming trim loss detected.': {
      en: 'Recipe BOM specifies 300g per portion (40 steaks sold = 12.0kg theoretical). Inventory ledger recorded 15.4kg consumption. 3.4kg excess unbilled portioning or trimming trim loss detected.',
      vi: 'Công thức BOM quy định 300g/phần (40 phần bán ra = 12,0kg lý thuyết). Sổ kho ghi nhận xuất 15,4kg, phát hiện 3,4kg hao hụt pha lọc hoặc chia phần chưa hóa đơn.',
    },
    'Over-trimming by junior prep cook and unrecorded complimentary test cuts.': {
      en: 'Over-trimming by junior prep cook and unrecorded complimentary test cuts.',
      vi: 'Phụ bếp sơ chế lọc thịt quá tay và cắt thử không ghi sổ.',
    },
    'Enforce pre-shift portion scale audit and conduct butchery yield retraining.': {
      en: 'Enforce pre-shift portion scale audit and conduct butchery yield retraining.',
      vi: 'Siết chặt kiểm tra cân định lượng đầu ca và đào tạo lại kỹ thuật pha lọc chuẩn.',
    },
    'Physical Inventory Audit Mismatch: Fresh Oysters Rockefeller': {
      en: 'Physical Inventory Audit Mismatch: Fresh Oysters Rockefeller',
      vi: 'Lệch kiểm kê kho thực tế: Hàu Đút Lò Phô Mai',
    },
    'Fresh Oysters (SKU-SEAFOOD-004)': {
      en: 'Fresh Oysters (SKU-SEAFOOD-004)',
      vi: 'Hàu sữa tươi (SKU-SEAFOOD-004)',
    },
    '176 pcs remaining': { en: '176 pcs remaining', vi: 'Tồn sổ sách 176 con' },
    '140 pcs counted in cold storage': { en: '140 pcs counted in cold storage', vi: 'Kiểm đếm thực tế kho lạnh 140 con' },
    'Daily closing physical stock count registered 36 missing oysters with zero corresponding POS sales or logged kitchen spoilage write-offs.': {
      en: 'Daily closing physical stock count registered 36 missing oysters with zero corresponding POS sales or logged kitchen spoilage write-offs.',
      vi: 'Kiểm kê cuối ngày ghi nhận thiếu 36 con hàu nhưng không có đơn bán POS hay phiếu hủy hao hụt tương ứng.',
    },
    'Unrecorded kitchen breakage and unauthorized staff meal usage.': {
      en: 'Unrecorded kitchen breakage and unauthorized staff meal usage.',
      vi: 'Vỡ hỏng tại bếp chưa ghi nhận và sử dụng làm suất ăn nhân viên chưa phép.',
    },
    'Require Head Chef dual-signature signoff on all raw shellfish pantry reconciliations.': {
      en: 'Require Head Chef dual-signature signoff on all raw shellfish pantry reconciliations.',
      vi: 'Yêu cầu chữ ký xác nhận kép của Bếp trưởng khi đối soát hải sản tươi.',
    },
    'Repetitive VIP Discount Overrides by Terminal CSH-02': {
      en: 'Repetitive VIP Discount Overrides by Terminal CSH-02',
      vi: 'Vượt trần chiết khấu VIP lặp lại tại Máy thu ngân CSH-02',
    },
    'Cashier Station 2 (Mai Le)': { en: 'Cashier Station 2 (Mai Le)', vi: 'Quầy Thu ngân 2 (Mai Le)' },
    '<= 1 override per shift': { en: '<= 1 override per shift', vi: '≤ 1 lần vượt trần / ca' },
    '4 overrides applied within 90 minutes': {
      en: '4 overrides applied within 90 minutes',
      vi: '4 lần vượt trần áp dụng trong 90 phút',
    },
    'Four manual 40% VIP discounts were processed sequentially without manager RFID card tap. Audit log indicates bypass code was shared.': {
      en: 'Four manual 40% VIP discounts were processed sequentially without manager RFID card tap. Audit log indicates bypass code was shared.',
      vi: 'Bốn giao dịch giảm 40% VIP thủ công thực hiện liên tiếp không quẹt thẻ RFID Quản lý. Nhật ký cho thấy mã mở khóa đã bị chia sẻ.',
    },
    'Manager passcode shared verbally during busy rush.': {
      en: 'Manager passcode shared verbally during busy rush.',
      vi: 'Mã xác thực Quản lý bị đọc truyền miệng trong giờ cao điểm.',
    },
    'Reset manager supervisor passcode immediately; mandate biometrics or physical RFID badge tap.': {
      en: 'Reset manager supervisor passcode immediately; mandate biometrics or physical RFID badge tap.',
      vi: 'Đổi ngay mật mã Quản lý; bắt buộc xác thực sinh trắc học hoặc thẻ RFID vật lý.',
    },
    'Margin Compression on Grilled Wagyu Skewers (COGS at 43%)': {
      en: 'Margin Compression on Grilled Wagyu Skewers (COGS at 43%)',
      vi: 'Thu hẹp biên lợi nhuận Bò Wagyu Nướng Xiên (Giá vốn 43%)',
    },
    'Target Food Cost: <= 35%': { en: 'Target Food Cost: <= 35%', vi: 'Giá vốn mục tiêu: ≤ 35%' },
    'Actual Food Cost: 43.0%': { en: 'Actual Food Cost: 43.0%', vi: 'Giá vốn thực tế: 43,0%' },
    'Recent wholesale supplier invoice price surge of Australian Wagyu beef (+18%) eroded unit gross margin from 65% down to 57%.': {
      en: 'Recent wholesale supplier invoice price surge of Australian Wagyu beef (+18%) eroded unit gross margin from 65% down to 57%.',
      vi: 'Giá nhập sỉ thịt bò Wagyu Úc tăng 18% gần đây khiến biên lợi nhuận gộp món giảm từ 65% xuống 57%.',
    },
    'Supplier price hike without menu selling price recalibration.': {
      en: 'Supplier price hike without menu selling price recalibration.',
      vi: 'Nhà cung cấp tăng giá nhưng giá bán thực đơn chưa được điều chỉnh.',
    },
    'Adjust menu selling price to 345,000 VND or renegotiate bulk purchase rates.': {
      en: 'Adjust menu selling price to 345,000 VND or renegotiate bulk purchase rates.',
      vi: 'Điều chỉnh giá bán lên 345.000 ₫ hoặc đàm phán lại chiết khấu nhập số lượng lớn.',
    },
    'Expedite Weekend Ribeye & Prawn Stock Replenishment': {
      en: 'Expedite Weekend Ribeye & Prawn Stock Replenishment',
      vi: 'Đẩy nhanh nhập bổ sung Thăn bò Ribeye & Tôm sú cuối tuần',
    },
    'US Choice Ribeye Beef & Tiger Prawns': {
      en: 'US Choice Ribeye Beef & Tiger Prawns',
      vi: 'Thăn ngoại bò Mỹ Choice & Tôm sú tươi',
    },
    'Current stock is projected to run out on Friday at 20:30 based on 7-day ARIMA demand forecasting (+35% weekend customer surge).': {
      en: 'Current stock is projected to run out on Friday at 20:30 based on 7-day ARIMA demand forecasting (+35% weekend customer surge).',
      vi: 'Tồn kho hiện tại dự kiến cạn vào 20:30 Thứ Sáu theo dự báo nhu cầu ARIMA 7 ngày (+35% lượng khách cuối tuần).',
    },
    'Ribeye Stock: 6.8kg vs 17kg ROP. Prawns: 8.0kg vs 13.5kg ROP. Forecasted weekend covers: 135 tables.': {
      en: 'Ribeye Stock: 6.8kg vs 17kg ROP. Prawns: 8.0kg vs 13.5kg ROP. Forecasted weekend covers: 135 tables.',
      vi: 'Tồn Ribeye: 6,8kg so với ROP 17kg. Tôm sú: 8,0kg so với ROP 13,5kg. Dự báo cuối tuần: 135 bàn.',
    },
    'Issue expedited Purchase Orders for 25kg Ribeye and 20kg Tiger Prawns for delivery before Friday 14:00.': {
      en: 'Issue expedited Purchase Orders for 25kg Ribeye and 20kg Tiger Prawns for delivery before Friday 14:00.',
      vi: 'Phát hành đơn đặt hàng khẩn 25kg Thăn bò Ribeye và 20kg Tôm sú, yêu cầu giao trước 14:00 Thứ Sáu.',
    },
    'Prevent ~18,500,000 VND in lost banquet sales and avoid 86-item customer dissatisfaction.': {
      en: 'Prevent ~18,500,000 VND in lost banquet sales and avoid 86-item customer dissatisfaction.',
      vi: 'Ngăn chặn thất thoát ~18.500.000 ₫ doanh thu tiệc và tránh tình trạng hết món.',
    },
    'Trigger Flash Pairing Promo for Fresh Oysters Rockefeller': {
      en: 'Trigger Flash Pairing Promo for Fresh Oysters Rockefeller',
      vi: 'Kích hoạt Khuyến mãi ghép cặp nhanh cho Hàu Đút Lò Phô Mai',
    },
    'Fresh Oysters (140 pcs on hand / 2-day shelf life)': {
      en: 'Fresh Oysters (140 pcs on hand / 2-day shelf life)',
      vi: 'Hàu sữa tươi (140 con tồn kho / hạn dùng 2 ngày)',
    },
    'Inventory velocity dropped by 10% this week. Current stock of 140 pcs will exceed shelf life limit within 48 hours.': {
      en: 'Inventory velocity dropped by 10% this week. Current stock of 140 pcs will exceed shelf life limit within 48 hours.',
      vi: 'Tốc độ tiêu thụ giảm 10% tuần này. Lượng tồn 140 con sẽ quá hạn bảo quản trong 48 giờ tới.',
    },
    'Shelf life: 48 hours remaining. Normal demand: ~18 pcs/day. Projected spoilage: 85 pcs (~2,550,000 VND loss).': {
      en: 'Shelf life: 48 hours remaining. Normal demand: ~18 pcs/day. Projected spoilage: 85 pcs (~2,550,000 VND loss).',
      vi: 'Hạn sử dụng còn 48 giờ. Nhu cầu bình quân: ~18 con/ngày. Dự kiến hao hụt: 85 con (~2.550.000 ₫).',
    },
    'Create temporary combo: 1x Seafood Hotpot + 1x Oyster Rockefeller with 20% bundle discount.': {
      en: 'Create temporary combo: 1x Seafood Hotpot + 1x Oyster Rockefeller with 20% bundle discount.',
      vi: 'Tạo combo ngắn hạn: 1 Lẩu Hải Sản Chua Cay + 1 Hàu Đút Lò Phô Mai giảm 20%.',
    },
    'Recover 2,550,000 VND inventory value and generate 3,800,000 VND incremental appetizer revenue.': {
      en: 'Recover 2,550,000 VND inventory value and generate 3,800,000 VND incremental appetizer revenue.',
      vi: 'Thu hồi 2.550.000 ₫ giá trị tồn kho và tạo thêm 3.800.000 ₫ doanh thu khai vị.',
    },
    'Recalibrate Selling Price on Grilled Wagyu Skewers (x4)': {
      en: 'Recalibrate Selling Price on Grilled Wagyu Skewers (x4)',
      vi: 'Hiệu chỉnh giá bán Bò Wagyu Nướng Xiên (4 xiên)',
    },
    'DISH-103 Gross Margin (Current: 57%, Target: >= 65%)': {
      en: 'DISH-103 Gross Margin (Current: 57%, Target: >= 65%)',
      vi: 'Biên lợi nhuận DISH-103 (Hiện tại: 57%, Mục tiêu: ≥ 65%)',
    },
    'Wholesale Australian Wagyu cost increased by 18%, pushing COGS to 43%. Price has remained at 320,000 VND for 6 months.': {
      en: 'Wholesale Australian Wagyu cost increased by 18%, pushing COGS to 43%. Price has remained at 320,000 VND for 6 months.',
      vi: 'Giá sỉ bò Wagyu Úc tăng 18%, đẩy giá vốn lên 43%. Giá bán vẫn giữ 320.000 ₫ suốt 6 tháng qua.',
    },
    'Unit cost: 137,600 VND. Current price: 320,000 VND. Competitor benchmark: 350,000 - 380,000 VND.': {
      en: 'Unit cost: 137,600 VND. Current price: 320,000 VND. Competitor benchmark: 350,000 - 380,000 VND.',
      vi: 'Giá vốn: 137.600 ₫. Giá bán hiện tại: 320.000 ₫. Mặt bằng đối thủ: 350.000 - 380.000 ₫.',
    },
    'Adjust menu price from 320,000 VND to 345,000 VND and feature as Chef Premium Selection.': {
      en: 'Adjust menu price from 320,000 VND to 345,000 VND and feature as Chef Premium Selection.',
      vi: 'Điều chỉnh giá bán từ 320.000 ₫ lên 345.000 ₫ và gắn nhãn Tuyển chọn Bếp trưởng.',
    },
    '+5,250,000 VND monthly gross profit with negligible demand elasticity drop (< 3%).': {
      en: '+5,250,000 VND monthly gross profit with negligible demand elasticity drop (< 3%).',
      vi: 'Tăng +5.250.000 ₫ lợi nhuận gộp/tháng với độ co giãn cầu không đáng kể (< 3%).',
    },
    'Consolidate Produce Purchasing with GreenFarm Supplier': {
      en: 'Consolidate Produce Purchasing with GreenFarm Supplier',
      vi: 'Gộp đơn thu mua rau củ quả về nhà cung cấp GreenFarm',
    },
    'Produce & Vegetable Supplier Terms': {
      en: 'Produce & Vegetable Supplier Terms',
      vi: 'Điều khoản cung ứng Rau củ quả',
    },
    'Restaurant is currently ordering herbs, asparagus, and hotpot vegetables from three separate split vendors.': {
      en: 'Restaurant is currently ordering herbs, asparagus, and hotpot vegetables from three separate split vendors.',
      vi: 'Nhà hàng đang đặt rau thơm, măng tây và rau lẩu tách lẻ tại 3 nhà cung cấp khác nhau.',
    },
    'Monthly produce spend: 45,000,000 VND across 3 vendors. GreenFarm offers 8% tiered volume rebate.': {
      en: 'Monthly produce spend: 45,000,000 VND across 3 vendors. GreenFarm offers 8% tiered volume rebate.',
      vi: 'Chi phí rau củ: 45.000.000 ₫/tháng qua 3 đơn vị. GreenFarm chiết khấu 8% theo sản lượng.',
    },
    'Consolidate 100% of weekly produce orders under single master agreement with GreenFarm.': {
      en: 'Consolidate 100% of weekly produce orders under single master agreement with GreenFarm.',
      vi: 'Gộp 100% đơn đặt rau củ hàng tuần theo hợp đồng tổng với GreenFarm.',
    },
    'Estimated direct annual procurement savings of 43,200,000 VND and reduced receiving dock handling.': {
      en: 'Estimated direct annual procurement savings of 43,200,000 VND and reduced receiving dock handling.',
      vi: 'Tiết kiệm trực tiếp ước tính 43.200.000 ₫/năm và giảm thời gian kiểm nhận kho.',
    },
    'Establish Dynamic Safety Stock Buffers for Rain Forecast Days': {
      en: 'Establish Dynamic Safety Stock Buffers for Rain Forecast Days',
      vi: 'Thiết lập Tồn kho an toàn động cho những ngày dự báo mưa',
    },
    'Hotpot Broth & Meat Slice Inventory Buffer': {
      en: 'Hotpot Broth & Meat Slice Inventory Buffer',
      vi: 'Tồn dự phòng Nước dùng lẩu & Thịt bò lát',
    },
    'Historical correlation indicates +24% hotpot demand on days with recorded rainfall in Da Nang Central.': {
      en: 'Historical correlation indicates +24% hotpot demand on days with recorded rainfall in Da Nang Central.',
      vi: 'Tương quan lịch sử cho thấy nhu cầu món lẩu tăng +24% vào các ngày có mưa tại Đà Nẵng.',
    },
    'Weather forecast predicts 3 consecutive days of rain next week. Historical hotpot demand lifts from 98 to 122 pots/week.': {
      en: 'Weather forecast predicts 3 consecutive days of rain next week. Historical hotpot demand lifts from 98 to 122 pots/week.',
      vi: 'Dự báo tuần tới có 3 ngày mưa liên tiếp. Lượng gọi lẩu lịch sử tăng từ 98 lên 122 nồi/tuần.',
    },
    'Increase hotpot base broth prep by +25% on rainy forecast days and alert morning kitchen prep line.': {
      en: 'Increase hotpot base broth prep by +25% on rainy forecast days and alert morning kitchen prep line.',
      vi: 'Tăng +25% lượng nước dùng lẩu chuẩn bị vào ngày mưa và cảnh báo ca sơ chế sáng.',
    },
    'Capture +9,800,000 VND incremental hotpot sales without stockouts.': {
      en: 'Capture +9,800,000 VND incremental hotpot sales without stockouts.',
      vi: 'Nắm bắt thêm +9.800.000 ₫ doanh thu lẩu mà không bị thiếu nguyên liệu.',
    },
    'Promote High-Margin Iced Herbal Tea as Default Table Pairing': {
      en: 'Promote High-Margin Iced Herbal Tea as Default Table Pairing',
      vi: 'Đẩy mạnh bán Trà Thảo Mộc Ủ Lạnh biên lợi nhuận cao theo bàn',
    },
    'Beverage Attachment Rate & Palate Cleanser Upsell': {
      en: 'Beverage Attachment Rate & Palate Cleanser Upsell',
      vi: 'Tỷ lệ bán kèm Đồ uống & Gợi ý giải ngấy',
    },
    'Iced Herbal Tea yields 86% gross profit margin (Cost: 3,500 VND, Selling: 25,000 VND). Current attachment rate is 45%.': {
      en: 'Iced Herbal Tea yields 86% gross profit margin (Cost: 3,500 VND, Selling: 25,000 VND). Current attachment rate is 45%.',
      vi: 'Trà Thảo Mộc đạt biên lợi nhuận gộp 86% (Giá vốn: 3.500 ₫, Giá bán: 25.000 ₫). Tỷ lệ gọi kèm hiện tại là 45%.',
    },
    '980 glasses sold monthly. Apriori pairing rule shows 76% affinity with Seafood Spicy Hotpot.': {
      en: '980 glasses sold monthly. Apriori pairing rule shows 76% affinity with Seafood Spicy Hotpot.',
      vi: '980 ly bán mỗi tháng. Luật kết hợp Apriori cho thấy độ gắn kết 76% với Lẩu Hải Sản Chua Cay.',
    },
    'Train service staff to suggest herbal tea pitcher immediately upon seating spicy hotpot tables.': {
      en: 'Train service staff to suggest herbal tea pitcher immediately upon seating spicy hotpot tables.',
      vi: 'Đào tạo nhân viên phục vụ gợi ý bình trà thảo mộc ngay khi khách ngồi bàn lẩu cay.',
    },
    'Increase tea attachment to 65%, generating +6,250,000 VND high-margin revenue per month.': {
      en: 'Increase tea attachment to 65%, generating +6,250,000 VND high-margin revenue per month.',
      vi: 'Nâng tỷ lệ gọi kèm lên 65%, tạo thêm +6.250.000 ₫ doanh thu biên cao mỗi tháng.',
    },
    'Unresolved': {
      en: 'Unresolved',
      vi: 'Chưa xử lý',
    },
    'Uncategorized': {
      en: 'Uncategorized',
      vi: 'Chưa phân loại',
    },
  };

  const fiExact = findInDictionary(FI_EXACT_DICT, raw);
  if (fiExact) return fiExact[lang];

  return applyUnknownFallback('backendText', raw, lang, options);
}

function translateSingleApiErrorMessage(
  rawMsg: string,
  lang: SupportedLanguage,
  options?: UnknownFallbackOptions
): string {
  const trimmed = rawMsg.trim();
  if (!trimmed) {
    return lang === 'vi'
      ? 'Đã xảy ra lỗi không xác định. Vui lòng thử lại.'
      : 'An unexpected error occurred. Please try again.';
  }

  // 1. Auth & Session errors
  if (/session expired|invalid credentials|unauthorized|401/i.test(trimmed)) {
    if (/invalid.*password|invalid email|invalid credentials/i.test(trimmed)) {
      return lang === 'vi'
        ? 'Email/số điện thoại hoặc mật khẩu không hợp lệ.'
        : 'Invalid email/phone or password.';
    }
    return lang === 'vi'
      ? 'Phiên đăng nhập đã hết hạn hoặc không hợp lệ. Vui lòng đăng nhập lại.'
      : 'Session expired or invalid credentials. Please sign in again.';
  }

  if (/access denied|forbidden|403|admin or manager role/i.test(trimmed)) {
    return lang === 'vi'
      ? 'Truy cập bị từ chối. Bạn cần vai trò Quản trị viên hoặc Quản lý để truy cập tài nguyên này.'
      : 'Access denied. You need Admin or Manager role to access this resource.';
  }

  if (/unable to connect|network error|failed to fetch/i.test(trimmed)) {
    return lang === 'vi'
      ? 'Không thể kết nối tới máy chủ Operly. Vui lòng đảm bảo hệ thống máy chủ đang hoạt động.'
      : 'Unable to connect to the Operly server. Please ensure the backend is running.';
  }

  if (/suspended/i.test(trimmed)) {
    return lang === 'vi'
      ? 'Tài khoản này đã bị tạm khóa. Vui lòng liên hệ quản trị viên.'
      : 'This account has been suspended. Please contact administrator.';
  }

  // 2. Known NestJS DTO / Auth / Domain validation errors
  if (/email already exists/i.test(trimmed)) {
    return lang === 'vi' ? 'Email đã tồn tại trong hệ thống.' : 'Email already exists.';
  }

  if (/phone(?:\s+number)?\s+already exists/i.test(trimmed)) {
    return lang === 'vi'
      ? 'Số điện thoại đã tồn tại trong hệ thống.'
      : 'Phone number already exists.';
  }

  if (/insufficient stock/i.test(trimmed)) {
    return lang === 'vi' ? 'Tồn kho nguyên liệu không đủ.' : 'Insufficient stock.';
  }

  if (/passwords?\s+do not match/i.test(trimmed)) {
    return lang === 'vi' ? 'Mật khẩu xác nhận không khớp.' : 'Passwords do not match.';
  }

  if (/must be an email/i.test(trimmed)) {
    return lang === 'vi' ? 'Địa chỉ email không hợp lệ.' : 'Invalid email address format.';
  }

  if (/should not be empty/i.test(trimmed)) {
    return lang === 'vi'
      ? 'Vui lòng không để trống trường thông tin bắt buộc.'
      : 'Required field must not be empty.';
  }

  const minLenMatch = trimmed.match(/must be longer than or equal to (\d+) characters/i);
  if (minLenMatch) {
    return lang === 'vi'
      ? `Giá trị phải có ít nhất ${minLenMatch[1]} ký tự.`
      : `Value must be at least ${minLenMatch[1]} characters long.`;
  }

  if (
    /startDate must be before or equal to endDate|startDate.*cannot be after endDate/i.test(trimmed)
  ) {
    return lang === 'vi'
      ? 'Ngày bắt đầu phải trước hoặc bằng ngày kết thúc.'
      : 'Start date must be before or equal to end date.';
  }

  if (/must be formatted as YYYY-MM-DD|must be a valid calendar date|is not a valid calendar date/i.test(trimmed)) {
    return lang === 'vi'
      ? 'Định dạng hoặc giá trị ngày lịch không hợp lệ (định dạng chuẩn YYYY-MM-DD).'
      : 'Invalid calendar date or format (expected YYYY-MM-DD).';
  }

  if (/exceeds maximum allowed limit/i.test(trimmed)) {
    return lang === 'vi'
      ? 'Khoảng thời gian vượt quá giới hạn tối đa cho phép.'
      : 'Date range exceeds the maximum allowed limit.';
  }

  const statusMatch = trimmed.match(/^Request failed with status (\d+)$/i);
  if (statusMatch) {
    return lang === 'vi'
      ? `Yêu cầu thất bại với mã trạng thái ${statusMatch[1]}.`
      : `Request failed with status ${statusMatch[1]}`;
  }

  // 3. Entity not found (with or without ID)
  const notFoundMatch = trimmed.match(
    /^([A-Za-z]+(?:\s+[A-Za-z]+)*?)(?:\s+([A-Za-z0-9_-]*\d[A-Za-z0-9_-]*|[0-9a-f-]{8,}))?\s+not found$/i
  );
  if (notFoundMatch) {
    const rawEntity = notFoundMatch[1].trim();
    const entityId = notFoundMatch[2];
    const entityEntry = findInDictionary(ENTITY_NAME_MAPPINGS, rawEntity);
    if (entityEntry) {
      if (lang === 'vi') {
        return entityId
          ? `Không tìm thấy ${entityEntry.vi} (${entityId}).`
          : `Không tìm thấy ${entityEntry.vi}.`;
      }
      return entityId
        ? `${entityEntry.en} (${entityId}) not found.`
        : `${entityEntry.en} not found.`;
    }
    recordUnmappedValue('apiError.entity', rawEntity);
    return lang === 'vi' ? 'Không tìm thấy dữ liệu được yêu cầu.' : 'Requested resource not found.';
  }

  return applyUnknownFallback('apiError', trimmed, lang, options);
}

export function translateApiErrorValue(
  errorOrMessage: unknown,
  lang: SupportedLanguage,
  options?: UnknownFallbackOptions
): string {
  // Handle explicit arrays or NestJS Error objects carrying messages[] / data.message[]
  if (Array.isArray(errorOrMessage)) {
    const items = errorOrMessage
      .map((item) => translateSingleApiErrorMessage(String(item ?? ''), lang, options))
      .filter(Boolean);
    return items.length > 0
      ? items.join('; ')
      : translateSingleApiErrorMessage('', lang, options);
  }

  if (errorOrMessage && typeof errorOrMessage === 'object') {
    const errObj = errorOrMessage as {
      messages?: unknown;
      data?: { message?: unknown };
      message?: unknown;
    };
    if (Array.isArray(errObj.messages) && errObj.messages.length > 0) {
      return errObj.messages
        .map((m) => translateSingleApiErrorMessage(String(m ?? ''), lang, options))
        .join('; ');
    }
    if (Array.isArray(errObj.data?.message) && errObj.data.message.length > 0) {
      return errObj.data.message
        .map((m) => translateSingleApiErrorMessage(String(m ?? ''), lang, options))
        .join('; ');
    }
    if (typeof errObj.message === 'string' && errObj.message.includes('; ')) {
      const parts = errObj.message.split('; ').filter(Boolean);
      if (parts.length > 1) {
        return parts
          .map((p) => translateSingleApiErrorMessage(p, lang, options))
          .join('; ');
      }
    }
  }

  const raw =
    errorOrMessage instanceof Error
      ? errorOrMessage.message
      : typeof errorOrMessage === 'string'
      ? errorOrMessage
      : '';

  return translateSingleApiErrorMessage(raw, lang, options);
}
