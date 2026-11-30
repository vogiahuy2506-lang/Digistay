import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { requirePlatformAdmin } from '@/lib/admin/guard'
import { prisma } from '@/lib/db'

export const dynamic = 'force-dynamic'

const BodySchema = z.object({
  credits: z.number().int().min(1, 'Số credit phải >= 1').max(100_000),
  note: z.string().trim().min(3, 'Ghi rõ lý do (ít nhất 3 ký tự)').max(500),
})

/**
 * POST /api/admin/users/[userId]/ai-credits
 * Grants bonus AI credits for the current calendar month by recording a negative
 * credit offset in ai_usage_logs, and logs the operator action in ActivityLog.
 */
export async function POST(request: NextRequest, props: { params: Promise<{ userId: string }> }) {
  const { userId } = await props.params
  const granted = await requirePlatformAdmin()
  if (!granted.ok) return granted.response

  const parsed = BodySchema.safeParse(await request.json().catch(() => null))
  if (!parsed.success) {
    return NextResponse.json({ success: false, error: parsed.error.errors[0].message }, { status: 400 })
  }

  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { id: true, email: true, role: true },
  })
  if (!user) {
    return NextResponse.json({ success: false, error: 'Không tìm thấy tài khoản người dùng' }, { status: 404 })
  }

  await prisma.$transaction([
    prisma.aiUsageLog.create({
      data: {
        userId: user.id,
        feature: 'admin_bonus',
        credits: -parsed.data.credits,
      },
    }),
    prisma.activityLog.create({
      data: {
        userId: granted.admin.id,
        action: 'ADMIN_GRANT_AI_CREDITS',
        entityType: 'USER',
        entityId: user.id,
        metadata: {
          credits: parsed.data.credits,
          note: parsed.data.note,
          by: granted.admin.email,
          targetEmail: user.email,
        },
      },
    }),
  ])

  return NextResponse.json({ success: true, data: { granted: parsed.data.credits } })
}
