import { NextResponse } from 'next/server'
import { requirePlatformAdmin } from '@/lib/admin/guard'
import { prisma } from '@/lib/db'
import { vietnamMonth } from '@/lib/billing/limits'

export const dynamic = 'force-dynamic'

/**
 * GET /api/admin/ai-usage
 * Aggregated monthly AI Credit usage across features and top consuming accounts.
 */
export async function GET() {
  const granted = await requirePlatformAdmin()
  if (!granted.ok) return granted.response

  const { start, end } = vietnamMonth()

  const [featureGroups, userGroups] = await Promise.all([
    prisma.aiUsageLog.groupBy({
      by: ['feature'],
      where: { createdAt: { gte: start, lt: end } },
      _sum: { credits: true },
      _count: { _all: true },
    }),
    prisma.aiUsageLog.groupBy({
      by: ['userId'],
      where: { createdAt: { gte: start, lt: end }, credits: { gt: 0 } },
      _sum: { credits: true },
      _count: { _all: true },
      orderBy: { _sum: { credits: 'desc' } },
      take: 20,
    }),
  ])

  const userIds = userGroups.map((u) => u.userId)
  const users =
    userIds.length > 0
      ? await prisma.user.findMany({
          where: { id: { in: userIds } },
          select: { id: true, name: true, email: true },
        })
      : []
  const userMap = new Map(users.map((u) => [u.id, u]))

  const byFeature = featureGroups.map((g) => ({
    feature: g.feature,
    credits: g._sum.credits ?? 0,
    requests: g._count._all,
  }))

  const consumed = byFeature
    .filter((f) => f.feature !== 'admin_bonus' && f.credits > 0)
    .reduce((sum, f) => sum + f.credits, 0)
  const bonusGranted = Math.abs(
    byFeature.find((f) => f.feature === 'admin_bonus')?.credits ?? 0
  )
  const totalRequests = byFeature
    .filter((f) => f.feature !== 'admin_bonus')
    .reduce((sum, f) => sum + f.requests, 0)

  const topConsumers = userGroups.map((g) => ({
    userId: g.userId,
    name: userMap.get(g.userId)?.name ?? null,
    email: userMap.get(g.userId)?.email ?? g.userId,
    credits: g._sum.credits ?? 0,
    requests: g._count._all,
  }))

  return NextResponse.json({
    success: true,
    data: {
      periodStart: start.toISOString(),
      periodEnd: end.toISOString(),
      summary: {
        totalCreditsConsumed: consumed,
        totalBonusGranted: bonusGranted,
        totalRequests,
        activeAccounts: userGroups.length,
      },
      byFeature,
      topConsumers,
    },
  })
}
