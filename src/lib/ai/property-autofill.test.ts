import { describe, it, expect } from 'vitest'
import {
  extractPropertyHeuristic,
  suggestAmenitiesFromDescription,
} from './property-autofill'

describe('property-autofill', () => {
  it('suggests exact amenities mentioned in description (pool, breakfast, bicycle)', () => {
    const amenities = suggestAmenitiesFromDescription(
      'Mái Ngói Boutique có hồ bơi ngoài trời, phục vụ bữa sáng miễn phí và có xe đạp cho khách dạo phố.'
    )
    const slugs = amenities.map((a) => a.slug)
    expect(slugs).toContain('pool')
    expect(slugs).toContain('breakfast')
    expect(slugs).toContain('bicycle')
    expect(slugs).toHaveLength(3)
  })

  it('extracts check-in/out times and room types from pasted brochure text', () => {
    const result = extractPropertyHeuristic(
      `Khách sạn nhỏ xinh gần phố cổ, có hồ bơi và bữa sáng.
Nhận phòng lúc 14h00, trả phòng trước 11h30.
- Phòng Deluxe: 850k/đêm cho 2 người
- Phòng Gia Đình: 1.500.000đ/đêm cho 4 khách`
    )

    expect(result.checkInTime).toBe('14:00')
    expect(result.checkOutTime).toBe('11:30')
    expect(result.suggestedAmenities.map((a) => a.slug)).toEqual(['pool', 'breakfast'])
    expect(result.suggestedRooms).toHaveLength(2)
    expect(result.suggestedRooms[0]).toMatchObject({
      name: 'Phòng Deluxe',
      maxOccupancy: 2,
      weekdayPrice: 850_000,
    })
    expect(result.suggestedRooms[1]).toMatchObject({
      name: 'Phòng Gia Đình',
      maxOccupancy: 4,
      weekdayPrice: 1_500_000,
    })
  })
})
