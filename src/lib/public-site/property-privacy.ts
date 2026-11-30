export const PROPERTY_PRIVACY_POLICY_VERSION = '2026-11-30-law-91-2025'

export interface PropertyPrivacyContext {
  hotelName: string
  legalEntityType?: string | null
  businessName?: string | null
  taxCode?: string | null
  address: string
  phone?: string | null
  email?: string | null
}

export interface PrivacySection {
  heading: string
  paragraphs: string[]
}

export function buildBookingConsentSummary(hotelName: string, lang: 'vi' | 'en' = 'vi'): string {
  if (lang === 'en') {
    return `Guest consented to ${hotelName} (Data Controller) and DIGISO (Data Processor) collecting and processing personal reservation data (full name, phone, email, ID/passport upon check-in) under Vietnam Personal Data Protection Law No. 91/2025/QH15 and Decree 356/2025/ND-CP.`
  }
  return `Khách lưu trú đã đọc và đồng ý để ${hotelName} (Bên kiểm soát dữ liệu) cùng Công ty TNHH Giải pháp số DIGISO (Bên xử lý dữ liệu) thu thập và xử lý thông tin đặt phòng (họ tên, số điện thoại, email, giấy tờ tùy thân khi nhận phòng) theo Luật Bảo vệ dữ liệu cá nhân số 91/2025/QH15 và Nghị định 356/2025/NĐ-CP.`
}

export function generatePropertyPrivacySections(
  ctx: PropertyPrivacyContext,
  lang: 'vi' | 'en' = 'vi'
): PrivacySection[] {
  const controllerName = ctx.businessName?.trim() || ctx.hotelName
  const entityLabel =
    ctx.legalEntityType === 'HOUSEHOLD'
      ? lang === 'en'
        ? 'Household Business'
        : 'Hộ kinh doanh'
      : lang === 'en'
        ? 'Enterprise / Accommodation Operator'
        : 'Đơn vị chủ quản'

  if (lang === 'en') {
    return [
      {
        heading: '1. Data Controller & Data Processor',
        paragraphs: [
          `Data Controller: ${controllerName} (${entityLabel}${ctx.taxCode ? `, Tax ID: ${ctx.taxCode}` : ''}), located at ${ctx.address}${ctx.phone ? `, Phone: ${ctx.phone}` : ''}${ctx.email ? `, Email: ${ctx.email}` : ''}.`,
          'Data Processor: DIGISO Digital Solutions Co., Ltd. (operator of the Digistay booking and property management platform), hosting data securely on Google Cloud Platform (asia-southeast1, Singapore).',
        ],
      },
      {
        heading: '2. Personal Data Collected & Purpose',
        paragraphs: [
          'When you make a reservation or check in, we collect: Full name, phone number, email address, stay dates, room preferences, and upon check-in, Citizen ID (CCCD) or passport details as required by local stay registration laws.',
          'Purposes: Confirming reservations, supporting check-in/check-out, customer care, and complying with statutory hospitality reporting. Promotional messages via email or Zalo are sent only if you explicitly opt in.',
        ],
      },
      {
        heading: '3. Retention & Security Measures',
        paragraphs: [
          'All reservation data is encrypted in transit via HTTPS/TLS 1.3 and stored with role-based access control. Identity documents are accessible only to authorized management and deleted according to the property’s retention schedule.',
        ],
      },
      {
        heading: '4. Your Rights under Law 91/2025/QH15 & Decree 356/2025/ND-CP',
        paragraphs: [
          'You have the right to be informed, to consent or withdraw consent, to access and rectify your data, to request deletion or restriction of processing, to request a copy of your data, and to file complaints under Vietnam Personal Data Protection Law No. 91/2025/QH15.',
          `To exercise your rights, please contact ${controllerName}${ctx.email ? ` at ${ctx.email}` : ''}${ctx.phone ? ` or ${ctx.phone}` : ''}.`,
        ],
      },
    ]
  }

  return [
    {
      heading: '1. Bên kiểm soát dữ liệu và Bên xử lý dữ liệu',
      paragraphs: [
        `Bên kiểm soát dữ liệu cá nhân: ${controllerName} (${entityLabel}${ctx.taxCode ? `, MST: ${ctx.taxCode}` : ''}), địa chỉ: ${ctx.address}${ctx.phone ? `, Điện thoại: ${ctx.phone}` : ''}${ctx.email ? `, Email: ${ctx.email}` : ''}.`,
        'Bên xử lý dữ liệu cá nhân: Công ty TNHH Giải pháp số DIGISO — đơn vị cung cấp và vận hành hạ tầng kỹ thuật nền tảng đặt phòng trực tuyến Digistay (máy chủ Google Cloud Platform đặt tại Singapore, khu vực asia-southeast1).',
      ],
    },
    {
      heading: '2. Dữ liệu thu thập và Mục đích xử lý',
      paragraphs: [
        'Khi quý khách gửi yêu cầu đặt phòng hoặc nhận phòng, cơ sở lưu trú thu thập các thông tin: Họ và tên, số điện thoại, địa chỉ email, thời gian lưu trú, hạng phòng/dịch vụ lựa chọn và thông tin CCCD/CMND hoặc hộ chiếu khi làm thủ tục nhận phòng.',
        'Mục đích xử lý: Xác nhận và quản lý đơn đặt phòng, liên hệ hỗ trợ trước và trong kỳ nghỉ, thực hiện nghĩa vụ khai báo tạm trú theo quy định pháp luật. Thông tin ưu đãi qua Email hoặc Zalo chỉ được gửi khi quý khách chủ động đánh dấu đồng ý.',
      ],
    },
    {
      heading: '3. Bảo mật và Thời gian lưu trữ',
      paragraphs: [
        'Mọi dữ liệu truyền tải được mã hóa HTTPS/TLS 1.3 và kiểm soát truy cập theo vai trò (RBAC). Giấy tờ tùy thân chỉ chủ cơ sở và người quản lý được phép xem, lưu trữ an toàn và xóa theo thời hạn quy định hoặc khi khách hàng yêu cầu xóa.',
      ],
    },
    {
      heading: '4. Quyền của chủ thể dữ liệu (Luật 91/2025/QH15 & Nghị định 356/2025/NĐ-CP)',
      paragraphs: [
        'Quý khách có đầy đủ quyền theo Luật Bảo vệ dữ liệu cá nhân số 91/2025/QH15 và Nghị định 356/2025/NĐ-CP: quyền được biết; quyền đồng ý hoặc rút lại sự đồng ý; quyền truy cập, xem và yêu cầu chỉnh sửa dữ liệu; quyền yêu cầu xóa dữ liệu; quyền hạn chế hoặc phản đối xử lý; quyền yêu cầu cung cấp bản sao dữ liệu và quyền khiếu nại theo pháp luật.',
        `Mọi yêu cầu liên quan đến dữ liệu cá nhân, quý khách vui lòng liên hệ trực tiếp ${controllerName}${ctx.email ? ` qua email ${ctx.email}` : ''}${ctx.phone ? ` hoặc hotline ${ctx.phone}` : ''}.`,
      ],
    },
  ]
}
