'use client'

import * as React from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import { useLocale, useTranslations } from 'next-intl'
import { Building2, FileText, Lock, Receipt, Sparkles, Trash2, Zap } from 'lucide-react'
import { Alert, AlertDescription, Badge, Button, Loading, toast } from '@/components/ui'
import { formatVnd } from '@/lib/bookings/display'
import { apiError } from '@/lib/i18n/api-errors'
import { cn } from '@/lib/utils'
import { isPlanId, type Plan, type PlanId } from '@/lib/marketing/plans'
import type { PaymentView } from '@/lib/billing/view'
import { PurchaseDialog } from '@/app/(dashboard)/workspace/[slug]/(property)/billing/purchase-dialog'
import {
  planName,
  vnDate,
  type Billing,
  type BillingData,
  type ChangeKind,
  type ChangeView,
  type LimitKey,
  type State,
} from '@/app/(dashboard)/workspace/[slug]/(property)/billing/types'
import { NoAccess } from '@/components/payment/no-access'
import { routes } from '@/lib/utils/routes'

const STATE_TONE: Record<State, 'success' | 'warning' | 'danger' | 'secondary'> = {
  trial: 'secondary',
  active: 'success',
  grace: 'warning',
  locked: 'danger',
}
const LIMITS: LimitKey[] = ['properties', 'rooms', 'staff']

interface SavedBuyerProfile {
  type: 'company' | 'personal'
  name?: string
  taxCode?: string
  address?: string
  email?: string
  idNumber?: string
}

interface NoPlanAccountData {
  hasPlan: false
  plans: Plan[]
  yearlyMonths: number
  checkoutReady: boolean
  invitedWorkspaces: { id: string; name: string; slug: string; role: string }[]
}

type AccountBillingResponse =
  | NoPlanAccountData
  | (BillingData & {
      hasPlan?: true
      aiCredits?: { used: number; limit: number; remaining: number | null }
      ownedWorkspaces?: { id: string; name: string; slug: string }[]
      invitedWorkspaces?: { id: string; name: string; slug: string; role: string }[]
    })

export interface BillingPanelProps {
  workspaceId?: string
  workspaceSlug?: string
  accountLevel?: boolean
  inModal?: boolean
  allowed?: boolean
  onNavigate?: () => void
}

type BillingSubTab = 'overview' | 'locks' | 'history'

export function BillingPanel({
  workspaceId,
  workspaceSlug,
  accountLevel = false,
  inModal = false,
  allowed = true,
  onNavigate,
}: BillingPanelProps) {
  const t = useTranslations('dash.billing')
  const locale = useLocale() === 'en' ? 'en' : 'vi'
  const search = useSearchParams()
  const router = useRouter()

  const [data, setData] = React.useState<AccountBillingResponse | null>(null)
  const [error, setError] = React.useState('')
  const [forbidden, setForbidden] = React.useState(false)
  const [subTab, setSubTab] = React.useState<BillingSubTab>('overview')
  const [historyFilter, setHistoryFilter] = React.useState<'ALL' | 'PAID' | 'PENDING'>('ALL')
  const [savedVat, setSavedVat] = React.useState<SavedBuyerProfile | null>(null)
  const [deletingVat, setDeletingVat] = React.useState(false)
  const [billing, setBilling] = React.useState<Billing>(search.get('billing') === 'YEAR' ? 'YEAR' : 'MONTH')
  const [buying, setBuying] = React.useState<{ plan: PlanId; billing: Billing } | null>(null)
  const [resume, setResume] = React.useState<PaymentView | null>(null)
  const preset = React.useRef(search.get('plan'))

  const load = React.useCallback(async () => {
    const endpoint = accountLevel
      ? '/api/users/me/subscription'
      : workspaceId
        ? `/api/workspaces/${workspaceId}/subscription`
        : null
    if (!endpoint) return
    setForbidden(false)
    setError('')
    const [res, vatRes] = await Promise.all([
      fetch(endpoint, { cache: 'no-store' }).catch(() => null),
      accountLevel ? fetch('/api/users/me/invoice-profile', { cache: 'no-store' }).catch(() => null) : Promise.resolve(null),
    ])
    if (res?.status === 403) {
      setForbidden(true)
      return
    }
    const json = await res?.json().catch(() => null)
    if (!res?.ok || !json?.success) {
      setError(apiError(json?.error) || t('notReady'))
      return
    }
    setData(json.data)
    if (vatRes?.ok) {
      const vatJson = await vatRes.json().catch(() => null)
      setSavedVat(vatJson?.data ?? null)
    }
  }, [accountLevel, workspaceId, t])

  React.useEffect(() => {
    if (allowed && (accountLevel || workspaceId)) {
      setData(null)
      void load()
    }
  }, [allowed, accountLevel, workspaceId, load])

  React.useEffect(() => {
    const plan = preset.current
    if (!data || data.hasPlan === false || !plan || !isPlanId(plan) || !data.checkoutReady) return
    preset.current = null
    if (!data.changes[plan][billing].blocked) setBuying({ plan, billing })
  }, [data, billing])

  const handleDeleteVat = async () => {
    setDeletingVat(true)
    try {
      const res = await fetch('/api/users/me/invoice-profile', { method: 'DELETE' })
      if (res.ok) {
        setSavedVat(null)
        toast.success('Đã xóa thông tin xuất hóa đơn VAT đã lưu')
      }
    } finally {
      setDeletingVat(false)
    }
  }

  if (!allowed || forbidden) return <NoAccess title={t('title')} inPage />
  if (!data && !error) return <Loading className="py-16" />
  if (!data) {
    return (
      <Alert variant="destructive">
        <AlertDescription>{error}</AlertDescription>
      </Alert>
    )
  }

  // Invited staff account with no personal Digistay subscription
  if (data.hasPlan === false) {
    const price = (p: Plan) => (billing === 'YEAR' ? p.price * data.yearlyMonths : p.price)
    return (
      <div className="space-y-6">
        <section className="rounded-box border border-line bg-panel p-5 sm:p-6">
          <div className="flex items-start gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-acc/10 text-acc">
              <Sparkles className="h-5 w-5" />
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-base font-semibold text-fg">Tài khoản chưa đăng ký gói Digistay riêng</h2>
                <Badge variant="secondary">Tài khoản nhân viên</Badge>
              </div>
              <p className="mt-1 text-small text-muted">
                Bạn đang tham gia làm việc tại doanh nghiệp do người khác tạo. Chi phí gói dịch vụ do chủ doanh nghiệp chi trả. Nếu bạn muốn tự tạo khách sạn/homestay riêng, hãy khởi tạo doanh nghiệp để bắt đầu dùng thử hoặc chọn gói bên dưới.
              </p>
            </div>
          </div>

          {data.invitedWorkspaces.length > 0 && (
            <div className="mt-4 border-t border-line pt-4">
              <p className="text-xs font-semibold uppercase tracking-wider text-muted mb-2.5">
                Doanh nghiệp bạn đang tham gia
              </p>
              <div className="flex flex-wrap gap-2">
                {data.invitedWorkspaces.map((ws) => (
                  <button
                    key={ws.id}
                    type="button"
                    onClick={() => {
                      onNavigate?.()
                      router.push(routes.workspace(ws.slug))
                    }}
                    className="inline-flex items-center gap-2 rounded-lg border border-line bg-page px-3 py-1.5 text-xs font-medium text-fg hover:border-acc/50 transition-colors"
                  >
                    <Building2 className="h-3.5 w-3.5 text-acc" />
                    <span>{ws.name}</span>
                  </button>
                ))}
              </div>
            </div>
          )}
        </section>

        <section>
          <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
            <h2 className="font-serif text-[22px] leading-tight text-fg sm:text-[26px]">{t('choose')}</h2>
            <div role="radiogroup" aria-label={t('choose')} className="flex self-start rounded-ctl border border-line bg-panel p-1 sm:self-auto">
              {(['MONTH', 'YEAR'] as const).map((b) => (
                <button
                  key={b}
                  type="button"
                  role="radio"
                  aria-checked={billing === b}
                  onClick={() => setBilling(b)}
                  className={cn(
                    'flex h-8 items-center gap-2 rounded-[6px] px-3 text-xs sm:text-small font-medium transition-colors duration-160',
                    billing === b ? 'bg-ink text-on-ink' : 'text-fg/80 hover:text-fg'
                  )}
                >
                  {b === 'MONTH' ? t('monthly') : t('yearly')}
                  {b === 'YEAR' && (
                    <span className={cn('rounded-full px-2 py-0.5 text-[11px] font-semibold', billing === b ? 'bg-on-ink/15 text-on-ink' : 'bg-ok-soft text-ok')}>
                      {t('yearlyBadge', { months: 12 - data.yearlyMonths })}
                    </span>
                  )}
                </button>
              ))}
            </div>
          </div>

          <div className="mt-5 grid gap-4 md:grid-cols-3">
            {data.plans.map((p) => (
              <div key={p.id} className="flex flex-col rounded-box border border-line bg-panel p-4 sm:p-5">
                <h3 className="text-label font-medium uppercase text-muted">{t(`plans.${p.id}.name`)}</h3>
                <p className="mt-1.5 text-small text-muted">{t(`plans.${p.id}.fit`)}</p>
                <p key={billing} className="swap-in mt-4 flex flex-wrap items-baseline gap-1.5">
                  <span className="text-[24px] font-semibold leading-none tracking-[-0.01em] tabular-nums text-fg">
                    {formatVnd(price(p), locale)}
                  </span>
                  <span className="text-small text-muted">{billing === 'YEAR' ? t('perYear') : t('perMonth')}</span>
                </p>
                <ul className="mt-4 grid gap-1.5 border-t border-line/70 pt-3 text-xs sm:text-small text-fg/80">
                  <li>{t('planLimits', { properties: p.properties, rooms: p.rooms, staff: p.staff })}</li>
                </ul>
                <Button
                  className="mt-5 w-full"
                  size="md"
                  onClick={() => {
                    onNavigate?.()
                    router.push(routes.workspaces())
                  }}
                >
                  Tạo doanh nghiệp &amp; dùng thử
                </Button>
              </div>
            ))}
          </div>
        </section>
      </div>
    )
  }

  const sub = data.subscription
  const current = data.plans.find((p) => p.id === sub.plan) ?? data.plans[0]
  const price = (p: Plan) => (billing === 'YEAR' ? p.price * data.yearlyMonths : p.price)
  const action = (p: Plan, c: ChangeView) => {
    const amount = formatVnd(price(p), locale)
    if (c.blocked === 'RENEW_TOO_EARLY') return t('action.renewFrom', { date: vnDate(c.renewFrom!) })
    if (c.blocked === 'YEARLY_TO_MONTHLY') return t('action.yearLocked')
    if (c.blocked === 'CHANGE_SCHEDULED') return t('action.scheduledAlready')
    if (c.kind === 'downgrade') return t('action.downgrade', { date: vnDate(c.startsAt), price: amount })
    return t(`action.${c.kind}`, { price: amount })
  }

  const targetSlug = data.workspace.slug || workspaceSlug || ''
  const goCheckout = (plan: PlanId, b: Billing) => {
    onNavigate?.()
    router.push(routes.billingCheckout(targetSlug, plan, b))
  }

  const hasOverageOrLocks =
    Object.values(data.overage.over).some(Boolean) ||
    data.overage.locked.properties.length > 0 ||
    data.overage.locked.roomTypes.length > 0 ||
    data.overage.locked.members.length > 0

  const filteredPayments = data.payments.filter((p) => {
    if (historyFilter === 'ALL') return true
    return p.status === historyFilter
  })

  const subTabBtn = (key: BillingSubTab, label: string, icon: React.ReactNode, badge?: boolean) => (
    <button
      key={key}
      type="button"
      onClick={() => setSubTab(key)}
      className={cn(
        'inline-flex shrink-0 items-center gap-1.5 rounded-md px-3.5 py-2 text-xs sm:text-sm font-medium transition',
        subTab === key ? 'bg-panel text-acc shadow-sm' : 'text-muted hover:text-fg'
      )}
    >
      {icon}
      <span>{label}</span>
      {badge && <span className="h-2 w-2 rounded-full bg-warn" aria-hidden="true" />}
    </button>
  )

  return (
    <div className="space-y-6">
      {accountLevel && data.ownedWorkspaces && data.ownedWorkspaces.length > 0 && (
        <div className="flex flex-wrap items-center gap-2 rounded-xl border border-line bg-page/70 px-4 py-2.5 text-xs text-muted">
          <Building2 className="h-4 w-4 text-acc shrink-0" />
          <span>Gói thuộc tài khoản của bạn · Áp dụng cho các doanh nghiệp sở hữu:</span>
          <span className="font-semibold text-fg">
            {data.ownedWorkspaces.map((w) => w.name).join(', ')}
          </span>
        </div>
      )}

      {/* Sub-tabs */}
      <div className="flex w-fit max-w-full gap-1 overflow-x-auto rounded-lg bg-fg/5 p-1">
        {subTabBtn('overview', 'Tổng quan & Nâng cấp', <Sparkles className="w-4 h-4" />)}
        {subTabBtn('locks', 'Giới hạn & Khóa gói', <Lock className="w-4 h-4" />, hasOverageOrLocks)}
        {subTabBtn('history', 'Lịch sử thanh toán', <Receipt className="w-4 h-4" />)}
      </div>

      {subTab === 'overview' && (
        <div className="space-y-7">
          {/* The plan in force */}
          <section className={cn('grid gap-6 rounded-box border border-line bg-panel p-5 sm:p-6', !inModal && 'lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)] lg:gap-10')}>
            <div>
              <p className="text-label uppercase text-muted">{t('current')}</p>
              <div className="mt-2 flex flex-wrap items-center gap-3">
                <h2 className="font-serif text-[26px] leading-tight text-fg">
                  {sub.trial ? t('trialOf', { plan: planName(current.id) }) : planName(current.id)}
                </h2>
                <Badge variant={STATE_TONE[sub.state]}>{t(`state.${sub.state}`)}</Badge>
              </div>
              <p className="mt-3 text-body text-fg">
                {sub.state === 'trial' || sub.state === 'active'
                  ? `${t('validUntil', { date: vnDate(sub.periodEnd) })} · ${t('daysLeft', { days: sub.daysLeft })}`
                  : t('endedOn', { date: vnDate(sub.periodEnd) })}
              </p>
              {sub.state === 'grace' && (
                <p className="mt-2 text-small text-warn">
                  {t('graceLeft', { days: sub.graceDaysLeft, date: vnDate(sub.locksAt) })}
                </p>
              )}
              {sub.state === 'locked' && (
                <p className="mt-2 text-small text-err">
                  {t('lockedSince', { date: vnDate(sub.locksAt) })}
                </p>
              )}
              {data.scheduled && (
                <p className="mt-3 rounded-ctl border border-line bg-page px-3 py-2 text-small text-fg">
                  {t('scheduled', {
                    plan: planName(data.scheduled.plan),
                    billing: data.scheduled.billing === 'YEAR' ? t('yearly').toLowerCase() : t('monthly').toLowerCase(),
                    date: vnDate(data.scheduled.startsAt),
                  })}
                </p>
              )}
            </div>

            <dl className="grid gap-3.5">
              {LIMITS.map((k) => {
                const limit = data.limits[k]
                const used = data.usage[k]
                const ratio = limit > 0 ? Math.min(1, used / limit) : 0
                const tone = limit > 0 && used > limit ? 'bg-err' : ratio >= 0.8 ? 'bg-warn' : 'bg-ink'
                return (
                  <div key={k}>
                    <div className="flex items-baseline justify-between gap-4 text-small">
                      <dt className="text-fg/80">{t(`limits.${k}`)}</dt>
                      <dd className="tabular-nums text-fg">{limit === 0 ? t('noInvoices') : `${used} / ${limit}`}</dd>
                    </div>
                    <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-plain-soft" aria-hidden>
                      <div className={cn('h-full rounded-full', tone)} style={{ width: `${ratio * 100}%` }} />
                    </div>
                  </div>
                )
              })}

              {data.aiCredits && (
                <div>
                  <div className="flex items-baseline justify-between gap-4 text-small">
                    <dt className="text-fg/80 flex items-center gap-1.5">
                      <Zap className="h-3.5 w-3.5 text-acc" aria-hidden="true" />
                      AI Credit (trong tháng)
                    </dt>
                    <dd className="tabular-nums text-fg">
                      {data.aiCredits.limit < 0
                        ? `${data.aiCredits.used} / Không giới hạn`
                        : data.aiCredits.limit === 0
                          ? 'Không hỗ trợ'
                          : `${data.aiCredits.used} / ${data.aiCredits.limit}`}
                    </dd>
                  </div>
                  {data.aiCredits.limit > 0 && (
                    <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-plain-soft" aria-hidden>
                      <div
                        className={cn(
                          'h-full rounded-full',
                          data.aiCredits.used >= data.aiCredits.limit
                            ? 'bg-err'
                            : data.aiCredits.used / data.aiCredits.limit >= 0.8
                              ? 'bg-warn'
                              : 'bg-acc'
                        )}
                        style={{ width: `${Math.min(100, (data.aiCredits.used / data.aiCredits.limit) * 100)}%` }}
                      />
                    </div>
                  )}
                </div>
              )}
            </dl>
          </section>

          {savedVat && (
            <section className="rounded-box border border-line bg-panel p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-start gap-3 min-w-0">
                <FileText className="h-5 w-5 text-acc shrink-0 mt-0.5" />
                <div className="min-w-0 text-xs">
                  <p className="font-semibold text-fg text-sm">Thông tin xuất hóa đơn VAT đã lưu</p>
                  <p className="text-muted mt-0.5">
                    {savedVat.name || (savedVat.type === 'personal' ? 'Cá nhân' : 'Doanh nghiệp')}
                    {savedVat.taxCode ? ` · MST: ${savedVat.taxCode}` : ''}
                    {savedVat.idNumber ? ` · CCCD: ${savedVat.idNumber}` : ''}
                    {savedVat.email ? ` · ${savedVat.email}` : ''}
                  </p>
                  {savedVat.address && <p className="text-muted truncate">{savedVat.address}</p>}
                </div>
              </div>
              <Button
                type="button"
                variant="outline"
                size="sm"
                isLoading={deletingVat}
                onClick={handleDeleteVat}
                className="shrink-0 self-start sm:self-center"
              >
                <Trash2 className="w-3.5 h-3.5 mr-1.5" />
                Xóa thông tin VAT
              </Button>
            </section>
          )}

          {data.pending && !resume && !buying && (
            <Alert>
              <AlertDescription className="flex flex-wrap items-center justify-between gap-3">
                <span>{t('checkout.resume', { plan: planName(data.pending.plan), amount: formatVnd(data.pending.amount, locale) })}</span>
                <Button size="sm" variant="secondary" onClick={() => goCheckout(data.pending!.plan as PlanId, data.pending!.billing)}>
                  {t('checkout.resumeOpen')}
                </Button>
              </AlertDescription>
            </Alert>
          )}

          {/* The plans for sale */}
          <section>
            <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
              <h2 className="font-serif text-[22px] leading-tight text-fg sm:text-[26px]">{t('choose')}</h2>
              <div role="radiogroup" aria-label={t('choose')} className="flex self-start rounded-ctl border border-line bg-panel p-1 sm:self-auto">
                {(['MONTH', 'YEAR'] as const).map((b) => (
                  <button
                    key={b}
                    type="button"
                    role="radio"
                    aria-checked={billing === b}
                    onClick={() => setBilling(b)}
                    className={cn(
                      'flex h-8 items-center gap-2 rounded-[6px] px-3 text-xs sm:text-small font-medium transition-colors duration-160',
                      billing === b ? 'bg-ink text-on-ink' : 'text-fg/80 hover:text-fg'
                    )}
                  >
                    {b === 'MONTH' ? t('monthly') : t('yearly')}
                    {b === 'YEAR' && (
                      <span className={cn('rounded-full px-2 py-0.5 text-[11px] font-semibold', billing === b ? 'bg-on-ink/15 text-on-ink' : 'bg-ok-soft text-ok')}>
                        {t('yearlyBadge', { months: 12 - data.yearlyMonths })}
                      </span>
                    )}
                  </button>
                ))}
              </div>
            </div>

            {!data.checkoutReady && (
              <Alert variant="warning" className="mt-5">
                <AlertDescription>{t('notReady')}</AlertDescription>
              </Alert>
            )}

            <div className="mt-5 grid gap-4 md:grid-cols-3">
              {data.plans.map((p) => {
                const isCurrent = !sub.trial && p.id === sub.plan && billing === (sub.billing ?? 'MONTH')
                const change = data.changes[p.id][billing]
                return (
                  <div key={p.id} className={cn('flex flex-col rounded-box border bg-panel p-4 sm:p-5', isCurrent ? 'border-ink' : 'border-line')}>
                    <div className="flex items-center justify-between gap-3">
                      <h3 className="text-label font-medium uppercase text-muted">{t(`plans.${p.id}.name`)}</h3>
                      {isCurrent && <Badge variant="gray">{t('thisPlan')}</Badge>}
                    </div>
                    <p className="mt-1.5 text-small text-muted">{t(`plans.${p.id}.fit`)}</p>
                    <p key={billing} className="swap-in mt-4 flex flex-wrap items-baseline gap-1.5">
                      <span className="text-[24px] font-semibold leading-none tracking-[-0.01em] tabular-nums text-fg">
                        {formatVnd(price(p), locale)}
                      </span>
                      <span className="text-small text-muted">{billing === 'YEAR' ? t('perYear') : t('perMonth')}</span>
                    </p>
                    <ul className="mt-4 grid gap-1.5 border-t border-line/70 pt-3 text-xs sm:text-small text-fg/80">
                      <li>{t('planLimits', { properties: p.properties, rooms: p.rooms, staff: p.staff })}</li>
                    </ul>
                    <Button
                      className="mt-5 w-full"
                      size="md"
                      variant={isCurrent || change.kind === 'downgrade' || change.blocked ? 'secondary' : 'primary'}
                      disabled={!data.checkoutReady || Boolean(change.blocked)}
                      onClick={() => goCheckout(p.id, billing)}
                    >
                      {action(p, change)}
                    </Button>
                    {change.blocked === 'YEARLY_TO_MONTHLY' && (
                      <p className="mt-2 text-small text-muted">{t('action.yearLockedHint')}</p>
                    )}
                  </div>
                )
              })}
            </div>
            <p className="mt-4 text-small text-muted">
              {t('rulesNote', { days: sub.renewWindowDays })} {data.einvoice ? t('vatInvoice', { vat: data.einvoice.vat }) : t('vat')}
            </p>
          </section>
        </div>
      )}

      {subTab === 'locks' && (
        <section className="space-y-4">
          {!hasOverageOrLocks ? (
            <div className="rounded-box border border-line bg-panel p-6 text-center">
              <p className="text-sm font-semibold text-fg">Tất cả tài nguyên đều nằm trong hạn mức gói</p>
              <p className="mt-1 text-xs text-muted">
                Không có cơ sở, hạng phòng hoặc tài khoản nhân viên nào bị tạm khóa do vượt giới hạn.
              </p>
            </div>
          ) : (
            <div className="rounded-box border border-line bg-panel p-5 space-y-4">
              <OverageNote data={data} />
              <div className="flex justify-end">
                <Button size="sm" onClick={() => setSubTab('overview')}>
                  Nâng cấp gói để mở khóa ngay
                </Button>
              </div>
            </div>
          )}
        </section>
      )}

      {subTab === 'history' && (
        <section className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="font-serif text-[22px] leading-tight text-fg sm:text-[26px]">{t('history.title')}</h2>
            <div className="flex gap-1 rounded-lg bg-fg/5 p-1">
              {(['ALL', 'PAID', 'PENDING'] as const).map((status) => (
                <button
                  key={status}
                  type="button"
                  onClick={() => setHistoryFilter(status)}
                  className={cn(
                    'rounded-md px-3 py-1 text-xs font-medium transition',
                    historyFilter === status ? 'bg-panel text-acc shadow-xs' : 'text-muted hover:text-fg'
                  )}
                >
                  {status === 'ALL' ? 'Tất cả' : status === 'PAID' ? 'Đã thanh toán' : 'Đang chờ'}
                </button>
              ))}
            </div>
          </div>

          {filteredPayments.length === 0 ? (
            <p className="mt-3 text-small text-muted">{t('history.empty')}</p>
          ) : (
            <div className="overflow-x-auto rounded-box border border-line bg-panel">
              <table className="w-full min-w-[640px] text-small">
                <thead>
                  <tr className="border-b border-line text-left text-muted">
                    <th className="px-4 py-3 font-normal">{t('history.date')}</th>
                    <th className="px-4 py-3 font-normal">{t('history.plan')}</th>
                    <th className="px-4 py-3 text-right font-normal">{t('history.amount')}</th>
                    <th className="px-4 py-3 font-normal">{t('history.status')}</th>
                    <th className="px-4 py-3 font-normal">{t('history.period')}</th>
                    <th className="px-4 py-3 font-normal">{t('history.invoice')}</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredPayments.map((p) => (
                    <tr key={p.id} className="border-b border-line/70 last:border-b-0">
                      <td className="px-4 py-3 tabular-nums text-fg">{vnDate(p.paidAt ?? p.createdAt)}</td>
                      <td className="px-4 py-3 text-fg">
                        {planName(p.plan)} · {p.billing === 'YEAR' ? t('yearly') : t('monthly')}
                        {p.change && p.change !== 'new' && (
                          <span className="block text-[12px] text-muted">{t(`history.change.${p.change as ChangeKind}`)}</span>
                        )}
                      </td>
                      <td className="px-4 py-3 text-right tabular-nums text-fg">{formatVnd(p.amount, locale)}</td>
                      <td className="px-4 py-3">
                        <Badge variant={p.status === 'PAID' ? 'success' : 'warning'}>
                          {t(`history.${p.status === 'PAID' ? 'PAID' : 'PENDING'}`)}
                        </Badge>
                      </td>
                      <td className="px-4 py-3 tabular-nums text-fg/80">
                        {p.periodStart && p.periodEnd ? `${vnDate(p.periodStart)} – ${vnDate(p.periodEnd)}` : '—'}
                      </td>
                      <td className="px-4 py-3">
                        {p.invoice?.status === 'ISSUED' ? (
                          <a
                            href={`/api/workspaces/${data.workspace.id}/subscription/payments/${p.id}/invoice`}
                            target="_blank"
                            rel="noreferrer"
                            className="text-fg underline decoration-line underline-offset-4 hover:decoration-fg"
                          >
                            {p.invoice.number ? t('history.invoiceNumber', { number: p.invoice.number }) : t('history.invoicePdf')}
                          </a>
                        ) : p.invoice ? (
                          <span className="text-muted">{t('history.invoicePending')}</span>
                        ) : (
                          <span className="text-muted">—</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}

      {(buying || resume) && (
        <PurchaseDialog
          data={data}
          target={buying}
          resume={resume}
          locale={locale}
          onClose={() => {
            setBuying(null)
            setResume(null)
            void load()
          }}
        />
      )}
    </div>
  )
}

function OverageNote({ data }: { data: BillingData }) {
  const t = useTranslations('dash.billing')
  const { overage } = data
  const kinds = (['properties', 'rooms', 'staff'] as const).filter((k) => overage.over[k])
  const { properties, roomTypes, members } = overage.locked
  if (!kinds.length && !properties.length && !roomTypes.length && !members.length) return null
  return (
    <div className="grid gap-2 text-small lg:col-span-2">
      {kinds.length > 0 && overage.locksAt && (
        <p className="rounded-ctl border border-warn/40 bg-warn-soft p-3 text-warn">
          {t('banner.overGrace', {
            what: kinds.map((k) => `${t(`banner.overKinds.${k}`)} ${overage.over[k]!.used}/${overage.over[k]!.limit}`).join(', '),
            date: vnDate(overage.locksAt),
          })}
        </p>
      )}
      {(properties.length > 0 || roomTypes.length > 0 || members.length > 0) && (
        <div className="rounded-ctl border border-err/30 bg-err-soft p-3 text-err">
          <p className="font-medium">{t('overage.lockedTitle')}</p>
          <ul className="mt-1.5 grid gap-0.5">
            {properties.map((p) => (
              <li key={p.id}>{t('overage.property', { name: p.name })}</li>
            ))}
            {roomTypes.map((r) => (
              <li key={r.id}>{t('overage.roomType', { name: r.name, property: r.propertyName, rooms: r.rooms })}</li>
            ))}
            {members.map((m) => (
              <li key={m.userId}>{t('overage.member', { name: m.name ?? m.email })}</li>
            ))}
          </ul>
          <p className="mt-1.5 text-fg/80">{t('overage.howToUnlock')}</p>
        </div>
      )}
    </div>
  )
}
