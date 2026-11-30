import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { auth } from '@/lib/auth'
import { classifyImagesWithAI } from '@/lib/ai/image-classifier'
import { checkAndConsumeAiCredits } from '@/lib/billing/ai-credits'

const schema = z.object({
  images: z
    .array(
      z.object({
        id: z.string().min(1),
        url: z.string().url(),
        fileName: z.string().default('photo.jpg'),
      })
    )
    .min(1)
    .max(30),
  roomTypes: z
    .array(
      z.object({
        id: z.string().min(1),
        name: z.string().min(1),
      })
    )
    .default([]),
})

export async function POST(request: NextRequest) {
  try {
    const session = await auth()
    if (!session?.user?.id) {
      return NextResponse.json({ success: false, error: 'Vui lòng đăng nhập' }, { status: 401 })
    }

    const body = await request.json()
    const parsed = schema.safeParse(body)
    if (!parsed.success) {
      return NextResponse.json(
        { success: false, error: 'Danh sách ảnh cần phân loại không hợp lệ' },
        { status: 400 }
      )
    }

    const credit = await checkAndConsumeAiCredits({ userId: session.user.id, feature: 'photo_classify' })
    if (!credit.ok) {
      return NextResponse.json({ success: false, error: credit.error }, { status: credit.status })
    }

    const result = await classifyImagesWithAI(parsed.data.images, parsed.data.roomTypes)
    return NextResponse.json({ success: true, data: result })
  } catch (error) {
    console.error('[AI Classify Images Error]:', error)
    return NextResponse.json(
      { success: false, error: 'Không thể phân loại ảnh lúc này' },
      { status: 500 }
    )
  }
}
