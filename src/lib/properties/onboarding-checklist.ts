export interface OnboardingPropertySnapshot {
  name?: string | null
  phone?: string | null
  description?: string | null
  address?: string | null
  images?: { id: string }[]
  roomTypes?: { id: string; totalRooms: number; images?: { id: string }[] }[]
  pricing?: { roomTypeId?: string | null; weekdayPrice: number }[]
  policy?: {
    cancellationPolicy?: string | null
    cancellationHours?: number | null
    onlineDepositPercent?: number | null
  } | null
  bankAccounts?: { id: string }[]
  payos?: { propertyId?: string } | null
  sepay?: { propertyId?: string } | null
  momo?: { propertyId?: string } | null
  vnpay?: { propertyId?: string } | null
  businessName?: string | null
  taxCode?: string | null
  businessLicense?: string | null
  websiteSettings?: { isPublished?: boolean } | null
  _count?: { bookings?: number } | null
}

export interface OnboardingStepItem {
  id:
    | 'info_photos'
    | 'rooms_pricing'
    | 'policies'
    | 'payment_account'
    | 'legal'
    | 'publish_website'
    | 'test_booking'
  stepNumber: number
  title: string
  description: string
  actionLabel: string
  videoChapter: number
  completed: boolean
}

/**
 * Computes the 7-step "Việc cần làm để nhận đơn đầu tiên" checklist for a property.
 */
export function computeOnboardingChecklist(property: OnboardingPropertySnapshot): {
  steps: OnboardingStepItem[]
  completedCount: number
  totalCount: number
  isAllDone: boolean
} {
  const hasInfoAndPhotos = Boolean(
    property.name?.trim() &&
      property.phone?.trim() &&
      property.description?.trim() &&
      (property.images?.length ?? 0) > 0
  )

  const roomTypes = property.roomTypes ?? []
  const pricing = property.pricing ?? []
  const hasRoomsAndPricing =
    roomTypes.length > 0 &&
    roomTypes.every(
      (rt) =>
        rt.totalRooms > 0 &&
        (rt.images?.length ?? 0) > 0 &&
        pricing.some((p) => p.roomTypeId === rt.id && p.weekdayPrice > 0)
    )

  const hasPolicy = Boolean(
    property.policy &&
      (property.policy.cancellationPolicy?.trim() ||
        property.policy.cancellationHours != null ||
        property.policy.onlineDepositPercent != null)
  )

  const hasPaymentAccount = Boolean(
    (property.bankAccounts?.length ?? 0) > 0 ||
      property.payos ||
      property.sepay ||
      property.momo ||
      property.vnpay
  )

  const hasLegalInfo = Boolean(
    property.businessName?.trim() &&
      property.taxCode?.trim() &&
      (property.address?.trim() || property.businessLicense?.trim())
  )

  const isWebsitePublished = Boolean(property.websiteSettings?.isPublished)

  const hasTestBooking = (property._count?.bookings ?? 0) > 0

  const steps: OnboardingStepItem[] = [
    {
      id: 'info_photos',
      stepNumber: 1,
      title: 'Thông tin và ảnh khách sạn',
      description: 'Nhập tên, số điện thoại, mô tả giới thiệu và tải lên ít nhất 1 ảnh cơ sở.',
      actionLabel: 'Cập nhật thông tin',
      videoChapter: 1,
      completed: hasInfoAndPhotos,
    },
    {
      id: 'rooms_pricing',
      stepNumber: 2,
      title: 'Hạng phòng, giá và ảnh phòng',
      description: 'Tạo ít nhất 1 hạng phòng đủ số phòng vật lý, giá bán và ảnh minh họa.',
      actionLabel: 'Thiết lập hạng phòng',
      videoChapter: 2,
      completed: hasRoomsAndPricing,
    },
    {
      id: 'policies',
      stepNumber: 3,
      title: 'Chính sách hủy và cọc',
      description: 'Cài đặt quy định hủy phòng và tỷ lệ đặt cọc trực tuyến (nếu có).',
      actionLabel: 'Cài đặt chính sách',
      videoChapter: 1,
      completed: hasPolicy,
    },
    {
      id: 'payment_account',
      stepNumber: 4,
      title: 'Tài khoản nhận tiền',
      description: 'Thêm tài khoản ngân hàng VietQR hoặc kết nối cổng PayOS / SePay / MoMo.',
      actionLabel: 'Thêm tài khoản',
      videoChapter: 1,
      completed: hasPaymentAccount,
    },
    {
      id: 'legal',
      stepNumber: 5,
      title: 'Thông tin pháp lý',
      description: 'Nhập tên đơn vị kinh doanh và mã số thuế để hiển thị minh bạch trên website.',
      actionLabel: 'Nhập pháp lý',
      videoChapter: 1,
      completed: hasLegalInfo,
    },
    {
      id: 'publish_website',
      stepNumber: 6,
      title: 'Xem trước và xuất bản website',
      description: 'Kiểm tra giao diện trang đặt phòng và bật xuất bản để đón khách.',
      actionLabel: 'Mở trình dựng web',
      videoChapter: 3,
      completed: isWebsitePublished,
    },
    {
      id: 'test_booking',
      stepNumber: 7,
      title: 'Đặt thử một đơn',
      description: 'Tạo thử một đơn đặt phòng (hoặc đặt thử từ website) để kiểm tra luồng nhận đơn.',
      actionLabel: 'Đặt thử đơn',
      videoChapter: 4,
      completed: hasTestBooking,
    },
  ]

  const completedCount = steps.filter((s) => s.completed).length
  return {
    steps,
    completedCount,
    totalCount: steps.length,
    isAllDone: completedCount === steps.length,
  }
}
