import { describe, it, expect } from 'vitest'
import {
  buildBookingConsentSummary,
  generatePropertyPrivacySections,
} from './property-privacy'

describe('property-privacy', () => {
  it('names hotel as Data Controller and DIGISO as Data Processor under Law 91/2025/QH15', () => {
    const sections = generatePropertyPrivacySections(
      {
        hotelName: 'Mái Ngói Boutique',
        legalEntityType: 'ENTERPRISE',
        businessName: 'Công ty TNHH Mái Ngói',
        taxCode: '4001234567',
        address: '12 Trần Phú, Hội An',
        phone: '0905123456',
        email: 'hi@maingoi.vn',
      },
      'vi'
    )

    const fullText = sections.map((s) => `${s.heading} ${s.paragraphs.join(' ')}`).join('\n')
    expect(fullText).toContain('Bên kiểm soát dữ liệu cá nhân: Công ty TNHH Mái Ngói')
    expect(fullText).toContain('Bên xử lý dữ liệu cá nhân: Công ty TNHH Giải pháp số DIGISO')
    expect(fullText).toContain('91/2025/QH15')
    expect(fullText).toContain('356/2025/NĐ-CP')
  })

  it('builds a clear booking consent summary', () => {
    const summary = buildBookingConsentSummary('Mái Ngói Boutique', 'vi')
    expect(summary).toContain('Mái Ngói Boutique')
    expect(summary).toContain('DIGISO')
    expect(summary).toContain('91/2025/QH15')
  })
})
