import { NextResponse } from 'next/server'
import { auth } from '@/lib/auth'
import { prisma } from '@/lib/db'
import { PLAN_IDS, YEARLY_MONTHS, isPlanId, type Plan, type PlanId } from '@/lib/marketing/plans'
import { getPlatformPlans, getPlatformPlanDetails } from '@/lib/plans/dynamic-plans'
import { workspacePlan } from '@/lib/billing/subscription'
import { accountUsage } from '@/lib/billing/limits'
import { getAccountAiCredits } from '@/lib/billing/ai-credits'
import { platformPayosConfigured } from '@/lib/billing/platform-payos'
import { GRACE_DAYS, RENEW_WINDOW_DAYS, TRIAL_DAYS, planChange } from '@/lib/billing/period'
import { changeBlockMessage } from '@/lib/billing/checkout'
import { paymentView } from '@/lib/billing/view'
import { isPlatformEinvoiceReady, lastBuyer, platformVatLabel } from '@/lib/billing/einvoice'
import { overageView } from '@/lib/billing/overage'

/**
 * GET /api/users/me/subscription
 * Account-level Digistay subscription & billing summary:
 * - Owned workspaces share the owner's subscription.
 * - Invited employees with no owned workspaces receive `{ hasPlan: false }`
 *   instead of an error or a fake workspace trial.
 */
export async function GET() {
  try {
    const session = await auth()
    if (!session?.user?.id) {
      return NextResponse.json({ success: false, error: 'Vui lòng đăng nhập' }, { status: 401 })
    }

    const userId = session.user.id
    const now = new Date()

    const [ownedWorkspaces, invitedMemberships, dynamicPlans] = await Promise.all([
      prisma.workspace.findMany({
        where: { ownerId: userId },
        select: {
          id: true,
          name: true,
          slug: true,
          subscription: { select: { trial: true, periodEnd: true } },
        },
        orderBy: { createdAt: 'asc' },
      }),
      prisma.workspaceMember.findMany({
        where: {
          userId,
          planLockedAt: null,
          disabledAt: null,
          workspace: { ownerId: { not: userId } },
        },
        select: {
          role: true,
          workspace: { select: { id: true, name: true, slug: true } },
        },
      }),
      getPlatformPlans(),
    ])

    const invitedWorkspaces = invitedMemberships.map((m) => ({
      id: m.workspace.id,
      name: m.workspace.name,
      slug: m.workspace.slug,
      role: m.role,
    }))

    if (ownedWorkspaces.length === 0) {
      return NextResponse.json({
        success: true,
        data: {
          hasPlan: false,
          plans: dynamicPlans as unknown as Plan[],
          yearlyMonths: YEARLY_MONTHS,
          trialDays: TRIAL_DAYS,
          graceDays: GRACE_DAYS,
          checkoutReady: platformPayosConfigured(),
          ownedWorkspaces: [],
          invitedWorkspaces,
        },
      })
    }

    // Prefer an owned workspace with an active non-trial subscription, else the first owned workspace.
    const primary =
      ownedWorkspaces.find((w) => w.subscription && !w.subscription.trial) ?? ownedWorkspaces[0]
    const primaryId = primary.id
    const ownedIds = ownedWorkspaces.map((w) => w.id)

    const einvoiceReady = await isPlatformEinvoiceReady()
    const [current, usage, payments, buyer, me, overage] = await Promise.all([
      workspacePlan(primaryId, prisma, now),
      accountUsage(userId, prisma, now),
      prisma.subscriptionPayment.findMany({
        where: { workspaceId: { in: ownedIds } },
        orderBy: { createdAt: 'desc' },
        take: 25,
        include: { invoice: true },
      }),
      einvoiceReady ? lastBuyer(primaryId) : null,
      prisma.user.findUnique({ where: { id: userId }, select: { email: true } }),
      overageView(primaryId, now),
    ])
    const planDetails = await getPlatformPlanDetails(current.subscription.plan)
    const aiCredits = await getAccountAiCredits(userId, planDetails.monthlyAiCredits, now)

    const waiting = payments.find(
      (p) => p.status === 'PENDING' && (!p.expiresAt || p.expiresAt.getTime() > Date.now())
    )
    const sub = current.subscription
    const planIdsToQuote = Array.from(new Set([...PLAN_IDS, ...dynamicPlans.map((p) => p.id)]))
    const changes = Object.fromEntries(
      planIdsToQuote.map((plan) => [
        plan,
        Object.fromEntries(
          (['MONTH', 'YEAR'] as const).map((billing) => {
            const c = planChange(sub, { plan, billing }, now)
            return [
              billing,
              {
                kind: c.kind,
                startsAt: c.startsAt.toISOString(),
                endsAt: c.endsAt.toISOString(),
                lostDays: c.lostDays,
                blocked: c.blocked,
                blockedReason: c.blocked ? changeBlockMessage(c.blocked, c, sub) : null,
                renewFrom: c.renewFrom?.toISOString() ?? null,
              },
            ]
          })
        ),
      ])
    )

    return NextResponse.json({
      success: true,
      data: {
        hasPlan: true,
        workspace: { id: primary.id, name: primary.name, slug: primary.slug },
        ownedWorkspaces: ownedWorkspaces.map((w) => ({ id: w.id, name: w.name, slug: w.slug })),
        invitedWorkspaces,
        subscription: {
          plan: isPlanId(current.planId) ? current.planId : (current.planId as unknown as PlanId),
          billing: current.subscription.billing,
          trial: current.subscription.trial,
          periodStart: current.subscription.periodStart.toISOString(),
          periodEnd: current.subscription.periodEnd.toISOString(),
          state: current.state,
          daysLeft: current.daysLeft,
          graceDaysLeft: current.graceDaysLeft,
          locksAt: current.locksAt.toISOString(),
          renewWindowDays: RENEW_WINDOW_DAYS[sub.billing ?? 'MONTH'],
        },
        scheduled: sub.nextPlan
          ? {
              plan: isPlanId(sub.nextPlan) ? sub.nextPlan : (sub.nextPlan as unknown as PlanId),
              billing: sub.nextBilling,
              startsAt: sub.periodEnd.toISOString(),
              endsAt: sub.nextPeriodEnd?.toISOString() ?? null,
            }
          : null,
        changes,
        limits: {
          properties: current.plan.properties,
          rooms: current.plan.rooms,
          staff: current.plan.staff,
          invoices: current.plan.invoices,
        },
        usage,
        aiCredits,
        overage,
        plans: dynamicPlans as unknown as Plan[],
        yearlyMonths: YEARLY_MONTHS,
        trialDays: TRIAL_DAYS,
        graceDays: GRACE_DAYS,
        checkoutReady: platformPayosConfigured(),
        einvoice: einvoiceReady ? { vat: platformVatLabel(), email: me?.email ?? null, lastBuyer: buyer } : null,
        pending: waiting ? await paymentView(waiting) : null,
        payments: await Promise.all(
          payments
            .filter((p) => p.status === 'PAID' || p.status === 'PENDING')
            .map((p) => paymentView({ ...p, qrCode: null }))
        ),
      },
    })
  } catch (error) {
    console.error('Get user subscription error:', error)
    return NextResponse.json(
      { success: false, error: 'Đã xảy ra lỗi khi tải thông tin gói dịch vụ' },
      { status: 500 }
    )
  }
}
