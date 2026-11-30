/**
 * A workspace's Digistay plan in the database (src/lib/billing/period.ts has
 * the rules). Every workspace has one row: made with the workspace (trial),
 * or here on first read for a workspace that has none yet (made by an older
 * release, between the migration and the deploy).
 */
import { Prisma, type BillingPeriod, type PrismaClient, type Subscription } from '@prisma/client'
import { prisma } from '@/lib/db'
import { sendAfterResponse } from '@/lib/email/outbox'
import { isPlanId, planById, type Plan, type PlanId } from '@/lib/marketing/plans'
import { TRIAL_PLAN, subscriptionState, trialEndFrom, type SubscriptionState } from './period'
import { queueSubscriptionSwitched } from './emails'

type Db = PrismaClient | Prisma.TransactionClient

/** A new workspace's trial, for `workspace.create({ data: { subscription: { create: trialFields() } } })`. */
export function trialFields(now = new Date()) {
  return { plan: TRIAL_PLAN, trial: true, periodStart: now, periodEnd: trialEndFrom(now) }
}

/**
 * If the owner already has an active subscription in one of their workspaces,
 * inherit it for newly created workspaces; otherwise start the default trial.
 */
export async function inheritedOrTrialFields(userId: string, db: Db = prisma, now = new Date()) {
  const activeSub = await db.subscription.findFirst({
    where: {
      workspace: { ownerId: userId, deletedAt: null },
      periodEnd: { gt: now },
    },
    orderBy: [
      { trial: 'asc' }, // Prefer paid active subscriptions over trials
      { periodEnd: 'desc' },
    ],
  })

  if (activeSub) {
    return {
      plan: activeSub.plan,
      trial: activeSub.trial,
      billing: activeSub.billing,
      periodStart: now,
      periodEnd: activeSub.periodEnd,
    }
  }

  return {
    ...trialFields(now),
    billing: null as BillingPeriod | null,
  }
}

export async function ensureSubscription(workspaceId: string, db: Db = prisma, now = new Date()): Promise<Subscription> {
  const found = await db.subscription.findUnique({ where: { workspaceId } })
  if (found) return found
  // INSERT … ON CONFLICT DO NOTHING: parallel first reads (e.g. two requests
  // checking the lock at once) both find no row, and an upsert then fails on
  // the key for one of them.
  await db.subscription.createMany({
    data: { workspaceId, plan: TRIAL_PLAN, trial: true, periodStart: now, periodEnd: trialEndFrom(now) },
    skipDuplicates: true,
  })
  return db.subscription.findUniqueOrThrow({ where: { workspaceId } })
}

export interface WorkspacePlan extends SubscriptionState {
  subscription: Subscription
  planId: PlanId
  plan: Plan
}

/**
 * Starts the paid downgrade waiting for periodEnd once that has passed
 * (period.ts planChange). Done when the plan is read, so it switches on
 * time rather than at the next job; one conditional update, so concurrent
 * reads switch it once and the owner is emailed once.
 */
export async function startScheduledPlan(sub: Subscription, db: Db = prisma, now = new Date()): Promise<Subscription> {
  if (!sub.nextPlan || !sub.nextPeriodEnd || sub.periodEnd.getTime() > now.getTime()) return sub
  const switched = await db.subscription.updateMany({
    where: { workspaceId: sub.workspaceId, updatedAt: sub.updatedAt, nextPlan: sub.nextPlan },
    data: {
      plan: sub.nextPlan,
      billing: sub.nextBilling,
      trial: false,
      periodStart: sub.periodEnd,
      periodEnd: sub.nextPeriodEnd,
      reminders: Prisma.DbNull,
      nextPlan: null,
      nextBilling: null,
      nextPeriodEnd: null,
      nextPaymentId: null,
    },
  })
  if (switched.count === 1) {
    sendAfterResponse(await queueSubscriptionSwitched(sub.workspaceId, { plan: sub.nextPlan, from: sub.periodEnd, to: sub.nextPeriodEnd }, db))
  }
  return db.subscription.findUniqueOrThrow({ where: { workspaceId: sub.workspaceId } })
}

/** The plan in force and its state now. A locked workspace keeps its plan's limits for reading. */
export async function workspacePlan(workspaceId: string, db: Db = prisma, now = new Date()): Promise<WorkspacePlan> {
  const subscription = await startScheduledPlan(await ensureSubscription(workspaceId, db, now), db, now)
  const planId = isPlanId(subscription.plan) ? subscription.plan : TRIAL_PLAN
  return { subscription, planId, plan: planById(planId), ...subscriptionState(subscription, now) }
}

/**
 * Syncs an owner's active subscription state from `sourceWorkspaceId` to any other
 * non-deleted workspaces owned by the same `ownerId` so account-level plans stay consistent.
 */
export async function syncOwnerSubscriptions(ownerId: string, sourceWorkspaceId: string, db: Db = prisma) {
  const source = await db.subscription.findUnique({ where: { workspaceId: sourceWorkspaceId } })
  if (!source) return 0

  const siblingWorkspaces = await db.workspace.findMany({
    where: { ownerId, id: { not: sourceWorkspaceId } },
    select: { id: true },
  })
  if (siblingWorkspaces.length === 0) return 0

  const result = await db.subscription.updateMany({
    where: { workspaceId: { in: siblingWorkspaces.map((w) => w.id) } },
    data: {
      plan: source.plan,
      billing: source.billing,
      trial: source.trial,
      periodStart: source.periodStart,
      periodEnd: source.periodEnd,
      nextPlan: source.nextPlan,
      nextBilling: source.nextBilling,
      nextPeriodEnd: source.nextPeriodEnd,
    },
  })
  return result.count
}
