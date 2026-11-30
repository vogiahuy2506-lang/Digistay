import type { NavKey } from '@/components/layout/nav'

export const ADVANCED_MODULE_KEYS = [
  'menu',
  'blog',
  'leads',
  'cashbook',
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
