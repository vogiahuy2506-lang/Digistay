import { describe, it, expect } from 'vitest'
import { computeOnboardingChecklist } from './onboarding-checklist'

describe('computeOnboardingChecklist', () => {
  it('returns 0/7 for a brand new empty property', () => {
    const result = computeOnboardingChecklist({
      name: 'Mái Ngói Boutique',
      phone: '',
      description: '',
      images: [],
      roomTypes: [],
      pricing: [],
      policy: null,
      bankAccounts: [],
      websiteSettings: { isPublished: false },
      _count: { bookings: 0 },
    })

    expect(result.totalCount).toBe(7)
    expect(result.completedCount).toBe(0)
    expect(result.isAllDone).toBe(false)
    expect(result.steps.every((s) => !s.completed)).toBe(true)
  })

  it('tracks partial completion accurately', () => {
    const result = computeOnboardingChecklist({
      name: 'Mái Ngói Boutique',
      phone: '0905123456',
      description: 'Khách sạn nhỏ ở Hội An',
      address: '12 Trần Phú',
      images: [{ id: 'img_1' }],
      roomTypes: [{ id: 'rt_1', totalRooms: 2, images: [{ id: 'rimg_1' }] }],
      pricing: [{ roomTypeId: 'rt_1', weekdayPrice: 800_000 }],
      policy: null,
      bankAccounts: [{ id: 'bank_1' }],
      websiteSettings: { isPublished: false },
      _count: { bookings: 0 },
    })

    expect(result.completedCount).toBe(3)
    expect(result.isAllDone).toBe(false)
    expect(result.steps.find((s) => s.id === 'info_photos')?.completed).toBe(true)
    expect(result.steps.find((s) => s.id === 'rooms_pricing')?.completed).toBe(true)
    expect(result.steps.find((s) => s.id === 'payment_account')?.completed).toBe(true)
    expect(result.steps.find((s) => s.id === 'policies')?.completed).toBe(false)
    expect(result.steps.find((s) => s.id === 'legal')?.completed).toBe(false)
    expect(result.steps.find((s) => s.id === 'publish_website')?.completed).toBe(false)
    expect(result.steps.find((s) => s.id === 'test_booking')?.completed).toBe(false)
  })

  it('marks isAllDone = true when all 7 steps are complete', () => {
    const result = computeOnboardingChecklist({
      name: 'Mái Ngói Boutique',
      phone: '0905123456',
      description: 'Khách sạn nhỏ ở Hội An',
      address: '12 Trần Phú',
      images: [{ id: 'img_1' }],
      roomTypes: [{ id: 'rt_1', totalRooms: 2, images: [{ id: 'rimg_1' }] }],
      pricing: [{ roomTypeId: 'rt_1', weekdayPrice: 800_000 }],
      policy: { cancellationHours: 24, onlineDepositPercent: 30 },
      payos: { propertyId: 'prop_1' },
      businessName: 'Công ty TNHH Mái Ngói',
      taxCode: '4001234567',
      websiteSettings: { isPublished: true },
      _count: { bookings: 1 },
    })

    expect(result.completedCount).toBe(7)
    expect(result.totalCount).toBe(7)
    expect(result.isAllDone).toBe(true)
  })
})
