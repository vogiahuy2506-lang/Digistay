import { prisma } from '@/lib/db'
import { getPlatformPlanDetails } from '@/lib/plans/dynamic-plans'
import { vietnamMonth } from './limits'
import { workspacePlan } from './subscription'

export type AiFeatureKey =
  | 'chatbot'
  | 'content_gen'
  | 'smart_pricing'
  | 'autofill'
  | 'photo_classify'
  | 'website_ai'

export const AI_CREDIT_COSTS: Record<AiFeatureKey, number> = {
  chatbot: 1,
  content_gen: 1,
  smart_pricing: 1,
  autofill: 2,
  photo_classify: 2,
  website_ai: 5,
}

export interface AiCreditSummary {
  used: number
  limit: number // -1 = unlimited, 0 = disabled
  remaining: number | null
}

/**
 * Computes total AI credits consumed by an owner account in the current Vietnam calendar month.
 */
export async function getAccountAiCredits(
  userId: string,
  monthlyLimit: number,
  now = new Date()
): Promise<AiCreditSummary> {
  const { start, end } = vietnamMonth(now)
  const agg = await prisma.aiUsageLog.aggregate({
    where: {
      userId,
      createdAt: { gte: start, lt: end },
    },
    _sum: { credits: true },
  })
  const used = agg._sum.credits ?? 0
  const remaining = monthlyLimit < 0 ? null : Math.max(0, monthlyLimit - used)
  return { used, limit: monthlyLimit, remaining }
}

/**
 * Checks whether the workspace owner's plan allows `feature` and has enough AI Credits,
 * then records the credit consumption in `ai_usage_logs`.
 */
export async function checkAndConsumeAiCredits(input: {
  userId?: string
  workspaceId?: string
  propertyId?: string
  feature: AiFeatureKey
  credits?: number
  now?: Date
}): Promise<
  | { ok: true; used: number; limit: number; remaining: number | null }
  | { ok: false; status: number; error: string }
> {
  const now = input.now ?? new Date()
  const cost = input.credits ?? AI_CREDIT_COSTS[input.feature]

  let workspaceId = input.workspaceId
  if (!workspaceId && input.propertyId) {
    const prop = await prisma.property.findUnique({
      where: { id: input.propertyId },
      select: { workspaceId: true },
    })
    workspaceId = prop?.workspaceId
  }
  if (!workspaceId && input.userId) {
    const owned = await prisma.workspace.findFirst({
      where: { ownerId: input.userId },
      select: { id: true },
      orderBy: { createdAt: 'asc' },
    })
    workspaceId = owned?.id
  }

  if (!workspaceId) {
    return { ok: true, used: 0, limit: -1, remaining: null }
  }

  const ws = await prisma.workspace.findUnique({
    where: { id: workspaceId },
    select: { ownerId: true },
  })
  if (!ws) {
    return { ok: true, used: 0, limit: -1, remaining: null }
  }

  const currentPlan = await workspacePlan(workspaceId, prisma, now)
  const planDetails = await getPlatformPlanDetails(currentPlan.subscription.plan)

  if (input.feature === 'chatbot' && !planDetails.hasChatbotAi) {
    return {
      ok: false,
      status: 403,
      error: 'Gói hiện tại chưa bật Trợ lý Chatbot AI. Vui lòng nâng cấp gói để sử dụng.',
    }
  }
  if (input.feature === 'website_ai' && !planDetails.hasAiWebsiteBuilder) {
    return {
      ok: false,
      status: 403,
      error: 'Gói hiện tại chưa bật Thiết kế Website bằng AI. Vui lòng nâng cấp gói để sử dụng.',
    }
  }
  if ((input.feature === 'autofill' || input.feature === 'photo_classify') && !planDetails.hasAiPropertyTools) {
    return {
      ok: false,
      status: 403,
      error: 'Gói hiện tại chưa bật công cụ Điền nhanh & Phân loại ảnh AI.',
    }
  }

  const limit = planDetails.monthlyAiCredits
  if (limit === 0) {
    return {
      ok: false,
      status: 403,
      error: 'Gói hiện tại không bao gồm AI Credit. Vui lòng nâng cấp gói để sử dụng tính năng AI.',
    }
  }

  const summary = await getAccountAiCredits(ws.ownerId, limit, now)
  if (limit > 0 && summary.used + cost > limit) {
    return {
      ok: false,
      status: 402,
      error: `Đã hết hạn mức AI Credit trong tháng (${summary.used}/${limit} lượt). Vui lòng nâng cấp gói trong Gói & thanh toán.`,
    }
  }

  await prisma.aiUsageLog.create({
    data: {
      userId: ws.ownerId,
      workspaceId,
      propertyId: input.propertyId ?? null,
      feature: input.feature,
      credits: cost,
      createdAt: now,
    },
  })

  return {
    ok: true,
    used: summary.used + cost,
    limit,
    remaining: limit < 0 ? null : Math.max(0, limit - (summary.used + cost)),
  }
}
