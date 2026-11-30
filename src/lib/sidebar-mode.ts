import type { NavKey } from '@/components/layout/nav'

export const ADVANCED_MODULE_KEYS = [
  'services',
  'menu',
  'coupons',
  'channels',
  'leads',
  'blog',
  'customers',
  'payments',
  'cashbook',
  'reports',
] as const

export type AdvancedModuleKey = (typeof ADVANCED_MODULE_KEYS)[number]

export interface SidebarModePref {
  smallHotelMode: boolean
  enabledModules: AdvancedModuleKey[]
}

export const ADVANCED_MODULE_META: {
  key: AdvancedModuleKey
  label: string
  hint: string
}[] = [
  { key: 'menu', label: 'Nhà hàng & Thực đơn', hint: 'Quản lý món ăn, đồ uống phục vụ tại phòng hoặc nhà hàng.' },
  { key: 'blog', label: 'Bài viết & Tin tức', hint: 'Đăng bài cẩm nang du lịch, tin khuyến mãi lên website.' },
  { key: 'leads', label: 'Khách tiềm năng & Yêu cầu', hint: 'Theo dõi khách gửi form hỏi thông tin trước khi đặt.' },
  { key: 'cashbook', label: 'Sổ quỹ thu chi', hint: 'Theo dõi dòng tiền thu chi tiền mặt và ngân hàng hằng ngày.' },
  { key: 'services', label: 'Dịch vụ gia tăng', hint: 'Bán thêm đưa đón sân bay, thuê xe, giặt ủi...' },
  { key: 'coupons', label: 'Khuyến mãi & Mã giảm giá', hint: 'Tạo mã giảm giá cho khách đặt phòng trực tuyến.' },
  { key: 'channels', label: 'Kênh bán phòng OTA (iCal)', hint: 'Đồng bộ lịch với Airbnb, Booking.com, Agoda Homes.' },
  { key: 'customers', label: 'Quản lý khách hàng', hint: 'Danh bạ khách đã lưu trú và lịch sử đặt phòng.' },
  { key: 'payments', label: 'Thanh toán & Đối soát', hint: 'Tra cứu chi tiết các giao dịch thu tiền.' },
  { key: 'reports', label: 'Báo cáo doanh thu', hint: 'Thống kê doanh thu, công suất phòng theo tháng/năm.' },
]

export function parseSidebarMode(settings: unknown): SidebarModePref {
  const obj = settings && typeof settings === 'object' && !Array.isArray(settings)
    ? (settings as Record<string, unknown>)
    : {}
  // Default to true for small/new hotels so the sidebar stays clean (~11 core items)
  const smallHotelMode = typeof obj.smallHotelMode === 'boolean' ? obj.smallHotelMode : true
  const rawList = Array.isArray(obj.enabledModules) ? obj.enabledModules : []
  const allowedSet = new Set<string>(ADVANCED_MODULE_KEYS)
  const enabledModules = rawList.filter(
    (k): k is AdvancedModuleKey => typeof k === 'string' && allowedSet.has(k)
  )
  return { smallHotelMode, enabledModules }
}

export function isNavItemVisible(key: NavKey, pref?: SidebarModePref): boolean {
  if (!pref || !pref.smallHotelMode) return true
  if (!(ADVANCED_MODULE_KEYS as readonly string[]).includes(key)) return true
  return pref.enabledModules.includes(key as AdvancedModuleKey)
}
