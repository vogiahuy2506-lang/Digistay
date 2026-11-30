import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { auth } from '@/lib/auth'
import { extractPropertyFromText } from '@/lib/ai/property-autofill'
import { checkAndConsumeAiCredits } from '@/lib/billing/ai-credits'

const bodySchema = z.object({
  text: z.string().min(10, 'Vui lòng dán đoạn giới thiệu tối thiểu 10 ký tự').max(5000),
})

export async function POST(request: NextRequest) {
  try {
    const session = await auth()
    if (!session?.user?.id) {
      return NextResponse.json({ success: false, error: 'Vui lòng đăng nhập' }, { status: 401 })
    }

    const body = await request.json()
    const parsed = bodySchema.safeParse(body)
    if (!parsed.success) {
      return NextResponse.json(
        { success: false, error: parsed.error.errors[0].message },
        { status: 400 }
      )
    }

    const credit = await checkAndConsumeAiCredits({ userId: session.user.id, feature: 'autofill' })
    if (!credit.ok) {
      return NextResponse.json({ success: false, error: credit.error }, { status: credit.status })
    }

    const result = await extractPropertyFromText(parsed.data.text)
    return NextResponse.json({ success: true, data: result })
  } catch (error) {
    console.error('[AI Property Autofill Error]:', error)
    return NextResponse.json(
      { success: false, error: 'Không thể phân tích nội dung lúc này' },
      { status: 500 }
    )
  }
}
