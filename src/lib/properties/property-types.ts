export const PROPERTY_TYPES = [
  'HOTEL',
  'HOMESTAY',
  'RESORT',
  'VILLA',
  'MOTEL',
  'RESTAURANT',
  'OTHER',
] as const

export type PropertyTypeValue = (typeof PROPERTY_TYPES)[number]

export const PROPERTY_TYPE_LABELS: Record<PropertyTypeValue, { vi: string; en: string }> = {
  HOTEL: { vi: 'Khách sạn', en: 'Hotel' },
  HOMESTAY: { vi: 'Homestay', en: 'Homestay' },
  RESORT: { vi: 'Khu nghỉ dưỡng (Resort)', en: 'Resort' },
  VILLA: { vi: 'Biệt thự (Villa)', en: 'Villa' },
  MOTEL: { vi: 'Nhà nghỉ / Motel', en: 'Motel / Guesthouse' },
  RESTAURANT: { vi: 'Nhà hàng & Lưu trú', en: 'Restaurant & Stay' },
  OTHER: { vi: 'Loại hình khác', en: 'Other' },
}

export function getPropertyTypeOptions(locale: string = 'vi'): { value: PropertyTypeValue; label: string }[] {
  const isEn = locale === 'en'
  return PROPERTY_TYPES.map((value) => ({
    value,
    label: isEn ? PROPERTY_TYPE_LABELS[value].en : PROPERTY_TYPE_LABELS[value].vi,
  }))
}
