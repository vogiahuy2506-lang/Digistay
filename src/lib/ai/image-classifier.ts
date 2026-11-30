import { DEFAULT_GEMINI_MODEL } from './content-generator'
import { resizedImage } from '@/lib/media/image-url'

export type ImageCategorySuggestion =
  | 'cover'
  | 'room'
  | 'pool'
  | 'garden'
  | 'breakfast'
  | 'other'

export interface ClassifiableImageInput {
  id: string
  url: string
  fileName: string
}

export interface RoomTypeChoice {
  id: string
  name: string
}

export interface ImageClassificationResult {
  id: string
  category: ImageCategorySuggestion
  roomTypeId: string | null
  suggestPrimary: boolean
}

function normalizeText(s: string): string {
  return s
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
}

/**
 * Heuristic classifier based on file name and room type names.
 */
export function classifyImageHeuristic(
  item: ClassifiableImageInput,
  roomTypes: RoomTypeChoice[],
  index = 0
): ImageClassificationResult {
  const name = normalizeText(item.fileName)

  if (/pool|ho[\s_-]*boi|be[\s_-]*boi|swim/.test(name)) {
    return { id: item.id, category: 'pool', roomTypeId: null, suggestPrimary: false }
  }
  if (/breakfast|an[\s_-]*sang|bua[\s_-]*sang|nha[\s_-]*hang|restaurant|dining|buffet|food|cafe/.test(name)) {
    return { id: item.id, category: 'breakfast', roomTypeId: null, suggestPrimary: false }
  }
  if (/garden|san[\s_-]*vuon|vuon|exterior|ngoai[\s_-]*canh|facade|mat[\s_-]*tien|san[\s_-]*thuong/.test(name)) {
    return { id: item.id, category: 'garden', roomTypeId: null, suggestPrimary: false }
  }
  if (/cover|bia|hero|banner|overview|tong[\s_-]*quan/.test(name)) {
    return { id: item.id, category: 'cover', roomTypeId: null, suggestPrimary: true }
  }

  for (const rt of roomTypes) {
    const rtNorm = normalizeText(rt.name)
    const tokens = rtNorm.split(/\s+/).filter((t) => t.length >= 3 && t !== 'phong' && t !== 'room')
    if (tokens.some((tok) => name.includes(tok))) {
      return { id: item.id, category: 'room', roomTypeId: rt.id, suggestPrimary: false }
    }
  }

  if (/room|phong|bed|giuong|suite|deluxe|standard|family|villa|bungalow|studio/.test(name)) {
    return {
      id: item.id,
      category: 'room',
      roomTypeId: roomTypes[0]?.id ?? null,
      suggestPrimary: false,
    }
  }

  if (index === 0) {
    return { id: item.id, category: 'cover', roomTypeId: null, suggestPrimary: true }
  }

  return { id: item.id, category: 'other', roomTypeId: null, suggestPrimary: false }
}

async function fetchImageAsBase64(url: string): Promise<{ mimeType: string; data: string } | null> {
  try {
    const thumb = resizedImage(url, 480)
    const res = await fetch(thumb, { signal: AbortSignal.timeout(8000) })
    if (!res.ok) return null
    const contentType = res.headers.get('content-type') || 'image/jpeg'
    const buf = Buffer.from(await res.arrayBuffer())
    if (buf.byteLength > 2 * 1024 * 1024) return null
    return { mimeType: contentType.split(';')[0], data: buf.toString('base64') }
  } catch {
    return null
  }
}

/**
 * Classifies uploaded hotel photos into cover, room (matched to roomTypes), pool,
 * garden, breakfast, or other using Gemini Vision when available, with heuristic fallback.
 */
export async function classifyImagesWithAI(
  items: ClassifiableImageInput[],
  roomTypes: RoomTypeChoice[],
  apiKey?: string
): Promise<{ results: ImageClassificationResult[]; modelUsed: string }> {
  const heuristicResults = items.map((item, idx) => classifyImageHeuristic(item, roomTypes, idx))
  const key = apiKey || process.env.GEMINI_API_KEY
  if (!key || items.length === 0) {
    return { results: heuristicResults, modelUsed: 'heuristic-image-v1' }
  }

  try {
    const sample = items.slice(0, 24)
    const inlineParts = await Promise.all(sample.map((it) => fetchImageAsBase64(it.url)))
    const validIndices = inlineParts
      .map((p, idx) => (p ? idx : -1))
      .filter((idx) => idx >= 0)

    if (validIndices.length === 0) {
      return { results: heuristicResults, modelUsed: 'heuristic-image-v1' }
    }

    const roomListText = roomTypes.length > 0
      ? roomTypes.map((r) => `- id: "${r.id}", name: "${r.name}"`).join('\n')
      : 'Không có danh sách hạng phòng.'

    const parts: any[] = [
      {
        text: `Bạn là trợ lý phân loại ảnh khách sạn/homestay. Hãy xem ${validIndices.length} ảnh theo thứ tự dưới đây và trả về JSON mảng:
[{"index": 0, "category": "cover|room|pool|garden|breakfast|other", "roomTypeId": "id hoặc null", "suggestPrimary": true/false}]

Quy tắc:
- "cover": ảnh toàn cảnh mặt tiền, sảnh hoặc góc đẹp nhất phù hợp làm ảnh bìa (chỉ gợi ý suggestPrimary=true cho tối đa 1 ảnh đẹp nhất).
- "room": ảnh phòng ngủ, giường, phòng tắm -> nếu khớp một hạng phòng trong danh sách bên dưới thì gán roomTypeId, nếu không chắc chắn thì gán null.
- "pool": ảnh hồ bơi / bể bơi.
- "garden": ảnh sân vườn, cây xanh, khu ngoài trời.
- "breakfast": ảnh bữa sáng, bàn ăn, nhà hàng, đồ uống.
- "other": các ảnh khác.

DANH SÁCH HẠNG PHÒNG:
${roomListText}`,
      },
    ]

    for (const idx of validIndices) {
      const img = inlineParts[idx]!
      parts.push({ text: `Ảnh index ${idx} (tên file: ${sample[idx].fileName}):` })
      parts.push({ inlineData: { mimeType: img.mimeType, data: img.data } })
    }

    const url = `https://generativelanguage.googleapis.com/v1beta/models/${DEFAULT_GEMINI_MODEL}:generateContent?key=${key}`
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contents: [{ role: 'user', parts }],
        generationConfig: {
          temperature: 0.2,
          responseMimeType: 'application/json',
        },
      }),
    })

    if (!res.ok) {
      return { results: heuristicResults, modelUsed: 'heuristic-image-v1' }
    }

    const data = await res.json()
    const rawJson = data?.candidates?.[0]?.content?.parts?.[0]?.text
    if (!rawJson) {
      return { results: heuristicResults, modelUsed: 'heuristic-image-v1' }
    }

    const parsed = JSON.parse(rawJson)
    if (!Array.isArray(parsed)) {
      return { results: heuristicResults, modelUsed: 'heuristic-image-v1' }
    }

    const validCategories = new Set<ImageCategorySuggestion>([
      'cover',
      'room',
      'pool',
      'garden',
      'breakfast',
      'other',
    ])
    const validRoomIds = new Set(roomTypes.map((r) => r.id))

    const merged = [...heuristicResults]
    let primaryAssigned = false
    for (const entry of parsed) {
      const idx = typeof entry?.index === 'number' ? entry.index : -1
      if (idx < 0 || idx >= sample.length) continue
      const cat: ImageCategorySuggestion = validCategories.has(entry.category)
        ? entry.category
        : merged[idx].category
      const rtId =
        cat === 'room' && typeof entry.roomTypeId === 'string' && validRoomIds.has(entry.roomTypeId)
          ? entry.roomTypeId
          : null
      const suggestPrimary = Boolean(entry.suggestPrimary || cat === 'cover') && !primaryAssigned
      if (suggestPrimary) primaryAssigned = true

      merged[idx] = {
        id: sample[idx].id,
        category: cat,
        roomTypeId: rtId,
        suggestPrimary,
      }
    }

    return { results: merged, modelUsed: DEFAULT_GEMINI_MODEL }
  } catch {
    return { results: heuristicResults, modelUsed: 'heuristic-image-v1' }
  }
}
