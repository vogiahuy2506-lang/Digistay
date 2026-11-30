import { DEFAULT_GEMINI_MODEL } from './content-generator'

export interface SuggestedAmenity {
  slug: string
  name: string
}

export interface SuggestedRoomType {
  name: string
  maxOccupancy: number
  weekdayPrice: number
}

export interface PropertyAutofillResult {
  description: string
  checkInTime: string
  checkOutTime: string
  suggestedAmenities: SuggestedAmenity[]
  suggestedRooms: SuggestedRoomType[]
  modelUsed: string
}

const AMENITY_RULES: { slug: string; name: string; pattern: RegExp }[] = [
  { slug: 'pool', name: 'Hồ bơi', pattern: /hồ\s*bơi|bể\s*bơi|\bpool\b|swimming/i },
  { slug: 'breakfast', name: 'Bữa sáng miễn phí', pattern: /bữa\s*sáng|ăn\s*sáng|\bbreakfast\b/i },
  { slug: 'bicycle', name: 'Xe đạp miễn phí', pattern: /xe\s*đạp|đạp\s*xe|\bbicycle\b|\bbike\b/i },
  { slug: 'wifi', name: 'Wifi miễn phí', pattern: /wi-?fi|internet|mạng\s*không\s*dây/i },
  { slug: 'parking', name: 'Bãi đỗ xe', pattern: /đỗ\s*xe|đậu\s*xe|giữ\s*xe|bãi\s*xe|\bparking\b/i },
  { slug: 'ac', name: 'Điều hòa', pattern: /điều\s*h[oò]a|máy\s*lạnh|air\s*condition/i },
  { slug: 'restaurant', name: 'Nhà hàng', pattern: /nhà\s*hàng|\brestaurant\b/i },
  { slug: 'cafe', name: 'Bar & Cafe', pattern: /\bbar\b|quán\s*bar|cà\s*phê|\bcafe\b|\bcoffee\b/i },
  { slug: 'spa', name: 'Spa & Massage', pattern: /\bspa\b|massage|xông\s*hơi/i },
  { slug: 'gym', name: 'Phòng gym', pattern: /\bgym\b|phòng\s*tập|fitness/i },
  { slug: 'garden', name: 'Sân vườn', pattern: /sân\s*vườn|khu\s*vườn|\bgarden\b/i },
  { slug: 'laundry', name: 'Giặt ủi', pattern: /giặt\s*[ủu]i|giặt\s*là|\blaundry\b/i },
  { slug: 'airport', name: 'Đưa đón sân bay', pattern: /đưa\s*đón\s*sân\s*bay|xe\s*sân\s*bay|airport\s*shuttle/i },
  { slug: 'frontdesk', name: 'Lễ tân 24/7', pattern: /lễ\s*tân\s*24|24\/7|24\s*giờ/i },
  { slug: 'elevator', name: 'Thang máy', pattern: /thang\s*máy|\belevator\b|\blift\b/i },
  { slug: 'pet', name: 'Cho phép thú cưng', pattern: /thú\s*cưng|mang\s*chó|mang\s*mèo|pet\s*friendly/i },
]

/**
 * Matches standard amenities mentioned in a Vietnamese/English hotel description.
 */
export function suggestAmenitiesFromDescription(text: string): SuggestedAmenity[] {
  if (!text.trim()) return []
  const matched: SuggestedAmenity[] = []
  for (const rule of AMENITY_RULES) {
    if (rule.pattern.test(text)) {
      matched.push({ slug: rule.slug, name: rule.name })
    }
  }
  return matched
}

function normalizeTime(rawHour: string, rawMin?: string): string {
  const h = Math.min(23, Math.max(0, parseInt(rawHour, 10)))
  const m = rawMin ? Math.min(59, Math.max(0, parseInt(rawMin, 10))) : 0
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`
}

function parsePriceToken(raw: string, unit?: string): number {
  const cleaned = raw.replace(/[.,\s]/g, '')
  const num = parseInt(cleaned, 10)
  if (!Number.isFinite(num) || num <= 0) return 0
  const u = (unit || '').toLowerCase()
  if (u === 'k' || u === 'nghìn' || u === 'ngàn') return num * 1000
  if (u === 'tr' || u === 'triệu') return num * 1_000_000
  if (num < 5000) return num * 1000
  return num
}

/**
 * Rule-based fallback extractor when Gemini API is absent or unavailable.
 */
export function extractPropertyHeuristic(rawText: string): PropertyAutofillResult {
  const text = rawText.trim()

  const checkInMatch = text.match(/(?:nhận\s*phòng|check[\s-]*in)\s*(?:từ|sau|lúc|:)?\s*(\d{1,2})\s*(?:h|:|giờ)\s*(\d{1,2})?/i)
  const checkOutMatch = text.match(/(?:trả\s*phòng|check[\s-]*out)\s*(?:trước|lúc|:)?\s*(\d{1,2})\s*(?:h|:|giờ)\s*(\d{1,2})?/i)

  const checkInTime = checkInMatch ? normalizeTime(checkInMatch[1], checkInMatch[2]) : '14:00'
  const checkOutTime = checkOutMatch ? normalizeTime(checkOutMatch[1], checkOutMatch[2]) : '12:00'

  const suggestedAmenities = suggestAmenitiesFromDescription(text)

  const suggestedRooms: SuggestedRoomType[] = []
  const seenNames = new Set<string>()
  const lines = text.split(/\r?\n|;|•/).map((l) => l.trim()).filter(Boolean)
  for (const line of lines) {
    const roomMatch = line.match(
      /^(?:[-*+]\s*)?((?:phòng|hạng\s*phòng|villa|bungalow|suite|studio|deluxe|standard|superior|family|gia\s*đình|đôi|đơn)[^:\-–(\n]{1,40})/i
    )
    if (!roomMatch) continue
    const roomName = roomMatch[1].replace(/\s+\d[\d.,]*\s*(?:k|tr|triệu|nghìn|đ|vnđ|vnd).*$/i, '').trim()
    if (roomName.length < 3 || seenNames.has(roomName.toLowerCase())) continue
    seenNames.add(roomName.toLowerCase())

    const priceMatch = line.match(/(\d[\d.,]*)\s*(k|tr|triệu|nghìn|ngàn|đ|vnđ|vnd)?(?:\s*\/\s*đêm)?/i)
    const occMatch = line.match(/(\d+)\s*(?:người|khách|pax)/i)
    suggestedRooms.push({
      name: roomName,
      maxOccupancy: occMatch ? Math.min(20, Math.max(1, parseInt(occMatch[1], 10))) : 2,
      weekdayPrice: priceMatch ? parsePriceToken(priceMatch[1], priceMatch[2]) : 0,
    })
  }

  return {
    description: text.slice(0, 1000),
    checkInTime,
    checkOutTime,
    suggestedAmenities,
    suggestedRooms: suggestedRooms.slice(0, 8),
    modelUsed: 'heuristic-autofill-v1',
  }
}

/**
 * Extracts property description, check-in/out times, amenities, and room types
 * from pasted fanpage / Google Maps / brochure text for the owner to review.
 */
export async function extractPropertyFromText(
  rawText: string,
  apiKey?: string
): Promise<PropertyAutofillResult> {
  const heuristic = extractPropertyHeuristic(rawText)
  const key = apiKey || process.env.GEMINI_API_KEY
  if (!key) {
    return heuristic
  }

  const prompt = `Bạn là trợ lý thiết lập khách sạn Digistay. Hãy đọc đoạn giới thiệu cơ sở lưu trú dưới đây và trích xuất JSON chuẩn (chỉ trả về JSON, không markdown):
{
  "description": "Đoạn mô tả trau chuốt ngắn gọn 2-4 câu bằng tiếng Việt dựa trên thông tin có thật trong văn bản",
  "checkInTime": "HH:mm (mặc định 14:00 nếu không nêu)",
  "checkOutTime": "HH:mm (mặc định 12:00 nếu không nêu)",
  "amenityNames": ["Danh sách tiện ích có nhắc tới trong văn bản"],
  "rooms": [{ "name": "Tên hạng phòng", "maxOccupancy": 2, "weekdayPrice": 0 }]
}

VĂN BẢN GỐC:
${rawText.slice(0, 4000)}`

  try {
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${DEFAULT_GEMINI_MODEL}:generateContent?key=${key}`
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contents: [{ role: 'user', parts: [{ text: prompt }] }],
        generationConfig: {
          temperature: 0.2,
          responseMimeType: 'application/json',
        },
      }),
    })
    if (!res.ok) return heuristic

    const data = await res.json()
    const rawJson = data?.candidates?.[0]?.content?.parts?.[0]?.text
    if (!rawJson) return heuristic

    const parsed = JSON.parse(rawJson)
    const combinedAmenityText = `${rawText}\n${Array.isArray(parsed.amenityNames) ? parsed.amenityNames.join(', ') : ''}`
    const mergedAmenities = suggestAmenitiesFromDescription(combinedAmenityText)

    const aiRooms: SuggestedRoomType[] = Array.isArray(parsed.rooms)
      ? parsed.rooms
          .filter((r: any) => r && typeof r.name === 'string' && r.name.trim().length >= 2)
          .slice(0, 8)
          .map((r: any) => ({
            name: String(r.name).trim().slice(0, 80),
            maxOccupancy: typeof r.maxOccupancy === 'number' && r.maxOccupancy > 0 ? Math.min(20, r.maxOccupancy) : 2,
            weekdayPrice: typeof r.weekdayPrice === 'number' && r.weekdayPrice >= 0 ? Math.round(r.weekdayPrice) : 0,
          }))
      : heuristic.suggestedRooms

    return {
      description: typeof parsed.description === 'string' && parsed.description.trim()
        ? parsed.description.trim().slice(0, 1500)
        : heuristic.description,
      checkInTime: typeof parsed.checkInTime === 'string' && /^\d{2}:\d{2}$/.test(parsed.checkInTime)
        ? parsed.checkInTime
        : heuristic.checkInTime,
      checkOutTime: typeof parsed.checkOutTime === 'string' && /^\d{2}:\d{2}$/.test(parsed.checkOutTime)
        ? parsed.checkOutTime
        : heuristic.checkOutTime,
      suggestedAmenities: mergedAmenities,
      suggestedRooms: aiRooms.length > 0 ? aiRooms : heuristic.suggestedRooms,
      modelUsed: DEFAULT_GEMINI_MODEL,
    }
  } catch {
    return heuristic
  }
}
