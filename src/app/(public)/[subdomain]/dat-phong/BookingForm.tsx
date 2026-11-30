'use client'

import * as React from 'react'
import { useRouter } from 'next/navigation'
import { useLocale, useTranslations } from 'next-intl'
import { formatVnd } from '@/lib/bookings/display'
import { depositFor, quoteStay, type PricedService, type Rates } from '@/lib/pricing/quote'
import { cn } from '@/lib/utils'
import { SiteLink, useIsPreview, useSiteHref } from '../_components/site-base'
import { Container } from '../_components/site-ui'
import { StaySummary, type SummaryLine } from '../_components/booking/StaySummary'
import { apiError } from '@/lib/i18n/api-errors'
import { HOLD_HEADER, browserHoldSession } from '@/lib/bookings/hold-session'
import { trackMarketingEvent } from '@/components/marketing/MarketingTracking'
import type { DepositMode } from '@/lib/payments/deposit-mode'
import { Plus, Minus, Clock, ConciergeBell, Car, UtensilsCrossed, Shirt, Sparkles } from 'lucide-react'

interface Service extends PricedService {
  description: string | null
  category?: string | null
  coverImage?: string | null
  leadTimeHours?: number | null
}

function serviceCategoryIcon(category?: string | null) {
  switch (category) {
    case 'transport':
      return Car
    case 'food':
      return UtensilsCrossed
    case 'laundry':
      return Shirt
    case 'entertainment':
      return Sparkles
    default:
      return ConciergeBell
  }
}

function serviceCategoryLabel(category: string | null | undefined, tf: ReturnType<typeof useTranslations<'site.booking.form'>>) {
  if (!category) return null
  switch (category) {
    case 'laundry':
      return tf('categories.laundry')
    case 'transport':
      return tf('categories.transport')
    case 'food':
      return tf('categories.food')
    case 'entertainment':
      return tf('categories.entertainment')
    default:
      return tf('categories.other')
  }
}

const inputClass = (bad?: boolean) =>
  cn(
    'h-12 w-full border bg-panel px-3.5 text-[15px] text-fg placeholder:text-muted/80 focus:border-ink focus:outline-none focus:ring-[3px] focus:ring-ink/10 disabled:opacity-60',
    bad ? 'border-err bg-err-soft/40' : 'border-line',
  )

/** sessionStorage key the confirmation page reads the guest's email from (never sent to the server again). */
export const guestEmailKey = (token: string) => `digistay:booking:${token.slice(0, 24)}`

/**
 * Step 2 (Claude Design "Digistay Dat Phong"): guest details, the hotel's
 * services, a company invoice, its policies and how the guest pays; the
 * stay and its price on the right, priced by src/lib/pricing/quote.ts like
 * the booking route. The room is held (/api/bookings/room-lock) while the
 * guest fills this in; the booking releases the hold.
 */
export function BookingForm({
  property,
  room,
  rates,
  stay,
  services,
  policies,
  times,
  deposit,
  vatRate,
  backPath,
}: {
  property: { id: string; name: string; phone: string | null }
  room: { id: string; name: string; image: string | null; spec: string; baseOccupancy: number }
  rates: Rates
  stay: { checkIn: string; checkOut: string; adults: number; children: number }
  services: Service[]
  policies: { title: string; text: string }[]
  times: { checkIn: string; checkOut: string }
  /** mode: which gateway or manual transfer takes the deposit */
  deposit: { percent: number; deadlineMinutes: number; mode?: DepositMode } | null
  /** the hotel's VAT rate (%), included in its prices; null: none on its invoices */
  vatRate: number | null
  backPath: string
}) {
  const t = useTranslations('site')
  const tf = useTranslations('site.booking.form')
  const locale = useLocale()
  const lang = locale === 'en' ? 'en' : 'vi'
  const router = useRouter()
  const href = useSiteHref()
  const isPreview = useIsPreview()
  const [guest, setGuest] = React.useState({ name: '', phone: '', email: '', note: '' })
  const [qty, setQty] = React.useState<Record<string, number>>({})
  const [tried, setTried] = React.useState(false)
  const [sending, setSending] = React.useState(false)
  const [problem, setProblem] = React.useState<'roomGone' | 'badDates' | 'tooMany' | 'failed' | string | null>(null)
  const [wait, setWait] = React.useState(0)
  // Discount code (task 42): typed, then checked with POST /api/public/coupons/validate.
  const [couponInput, setCouponInput] = React.useState('')
  const [coupon, setCoupon] = React.useState<{ code: string; discount: number } | null>(null)
  const [couponError, setCouponError] = React.useState<string | null>(null)
  const [couponChecking, setCouponChecking] = React.useState(false)
  // Booked, but no link to the next pages (no signing secret on the server): the code here.
  const [bookedCode, setBookedCode] = React.useState<string | null>(null)
  const holdId = React.useRef<string | null>(null)
  const formRef = React.useRef<HTMLFormElement>(null)

  // Text typed before the page's script loaded is in the fields but not in
  // the state, and the next render would wipe it (seen on slow phones and in
  // e2e): keep it.
  React.useEffect(() => {
    const typed = (id: string) => formRef.current?.querySelector<HTMLInputElement | HTMLTextAreaElement>(`#${id}`)?.value ?? ''
    let exitEmail = ''
    try {
      exitEmail = window.sessionStorage.getItem(`ds_exit_email_${property.id}`) || ''
    } catch {}
    setGuest((g) => ({
      name: g.name || typed('bk-name'),
      phone: g.phone || typed('bk-phone'),
      email: g.email || typed('bk-email') || exitEmail,
      note: g.note || typed('bk-note'),
    }))
  }, [property.id])

  // Hold the room while the guest fills the form in, under the browser's one
  // hold session (hold-session.ts): a reload replaces the hold, never adds one.
  // Leaving the page (another page, the tab closed) frees the room at once,
  // not 15 minutes later; coming back to it from the history holds it again.
  React.useEffect(() => {
    let live = true
    const session = browserHoldSession()
    const sessionHeader: Record<string, string> = session ? { [HOLD_HEADER]: session } : {}
    const hold = () =>
      fetch('/api/bookings/room-lock', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...sessionHeader },
        body: JSON.stringify({ propertyId: property.id, roomTypeId: room.id, checkInDate: stay.checkIn, checkOutDate: stay.checkOut }),
      })
        .then(async (res) => {
          const data = await res.json().catch(() => ({}))
          if (!live) return
          if (data.success) holdId.current = data.data.lockId
          else if (res.status === 409) setProblem('roomGone')
        })
        .catch(() => {})
    const release = () => {
      const id = holdId.current
      holdId.current = null
      if (!id) return
      fetch(`/api/bookings/room-lock?lockId=${encodeURIComponent(id)}`, { method: 'DELETE', headers: sessionHeader, keepalive: true }).catch(() => {})
    }
    const restored = (e: PageTransitionEvent) => {
      if (e.persisted) void hold()
    }
    void hold()
    window.addEventListener('pagehide', release)
    window.addEventListener('pageshow', restored)
    return () => {
      live = false
      window.removeEventListener('pagehide', release)
      window.removeEventListener('pageshow', restored)
      release()
    }
  }, [property.id, room.id, stay.checkIn, stay.checkOut])

  React.useEffect(() => {
    if (wait <= 0) return
    const id = setTimeout(() => setWait((w) => w - 1), 1000)
    return () => clearTimeout(id)
  }, [wait])

  const [ratePackage, setRatePackage] = React.useState<'ROOM_ONLY' | 'WITH_BREAKFAST'>('ROOM_ONLY')
  const [marketingConsent, setMarketingConsent] = React.useState(false)
  const chosen = services.filter((s) => (qty[s.id] ?? 0) > 0).map((service) => ({ service, quantity: qty[service.id] }))
  const quote = quoteStay({
    rates,
    checkIn: new Date(`${stay.checkIn}T00:00:00+07:00`),
    checkOut: new Date(`${stay.checkOut}T00:00:00+07:00`),
    numAdults: stay.adults,
    numChildren: stay.children,
    baseOccupancy: room.baseOccupancy,
    ratePackage,
    services: chosen,
  })
  // The previewed discount (POST /api/public/coupons/validate). The server
  // re-checks everything under a row lock at booking time and never trusts it.
  const discountedTotal = coupon ? Math.max(0, Math.round(quote.total) - coupon.discount) : quote.total
  const validatedTotal = React.useRef<number | null>(null)
  const applyCoupon = async (code: string, subtotal: number) => {
    const res = await fetch('/api/public/coupons/validate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ propertyId: property.id, code, subtotal: Math.round(subtotal) }),
    })
    const data = await res.json().catch(() => ({}))
    if (res.ok && data.success) {
      validatedTotal.current = Math.round(subtotal)
      setCoupon({ code: data.data.coupon.code, discount: data.data.discount })
      setCouponError(null)
    } else {
      validatedTotal.current = null
      setCoupon(null)
      setCouponError(apiError(data.error) ?? tf('failed'))
    }
  }

  // Pre-fill discount code saved from exit-intent popup if available
  React.useEffect(() => {
    trackMarketingEvent('InitiateCheckout', {
      content_name: room.name,
      content_ids: [room.id],
      value: quote.total,
      currency: 'VND',
    })
    try {
      const exitCoupon = window.sessionStorage.getItem(`ds_exit_coupon_${property.id}`)
      if (exitCoupon && !couponInput) {
        setCouponInput(exitCoupon)
        void applyCoupon(exitCoupon, quote.total)
      }
    } catch {}
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [property.id])

  const submitCoupon = async () => {
    const code = couponInput.trim()
    if (!code || couponChecking || sending) return
    setCouponChecking(true)
    try {
      await applyCoupon(code, quote.total)
    } finally {
      setCouponChecking(false)
    }
  }
  // The total moves when the guest adds services: re-check the code against
  // the new subtotal so the green line never shows a stale amount.
  React.useEffect(() => {
    if (!coupon || couponChecking) return
    if (validatedTotal.current === Math.round(quote.total)) return
    let live = true
    setCouponChecking(true)
    const id = setTimeout(async () => {
      try {
        await applyCoupon(coupon.code, quote.total)
      } finally {
        if (live) setCouponChecking(false)
      }
    }, 400)
    return () => {
      live = false
      clearTimeout(id)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [quote.total])
  const depositAmount = deposit ? depositFor(discountedTotal, deposit.percent) : 0
  const money = (n: number) => formatVnd(n, lang)
  const nightsText = t('units.nights', { count: quote.nights })

  const digits = guest.phone.replace(/\D/g, '').length
  const errors = {
    name: guest.name.trim().length < 2 && tf('nameError'),
    phone: (!/^[0-9+().\s-]*$/.test(guest.phone.trim()) || digits < 8 || digits > 15) && tf('phoneError'),
    email: !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(guest.email.trim()) && tf('emailError'),
  }
  const shown = (k: keyof typeof errors) => (tried ? errors[k] : false)
  const errorCount = Object.values(errors).filter(Boolean).length

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    setTried(true)
    if (errorCount > 0 || wait > 0) return
    setSending(true)
    setProblem(null)
    try {
      const res = await fetch('/api/public/bookings', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          propertyId: property.id,
          roomTypeId: room.id,
          guestName: guest.name.trim(),
          guestPhone: guest.phone.trim(),
          guestEmail: guest.email.trim(),
          guestNote: guest.note.trim() || undefined,
          checkInDate: stay.checkIn,
          checkOutDate: stay.checkOut,
          numAdults: stay.adults,
          numChildren: stay.children,
          services: chosen.map((c) => ({ serviceId: c.service.id, quantity: c.quantity })),
          ratePackage,
          marketingConsent,
          ...(holdId.current && { holdId: holdId.current }),
          ...(coupon && { couponCode: coupon.code }),
          // The guest's emails come in the page's language.
          locale: lang,
        }),
      })
      const data = await res.json().catch(() => ({}))
      // The booking took the hold: nothing left to release when the page goes.
      if (res.ok && data.success) holdId.current = null
      if (res.ok && data.success && !data.data.token) {
        setBookedCode(data.data.bookingCode)
        setSending(false)
        return
      }
      if (res.ok && data.success) {
        try {
          sessionStorage.setItem(guestEmailKey(data.data.token), guest.email.trim())
        } catch {
          // Private mode: the confirmation just says "the email you entered".
        }
        router.push(href(`/${data.data.deposit ? 'dat-coc' : 'xac-nhan'}/${data.data.token}`))
        return
      }
      if (res.status === 429) {
        setProblem('tooMany')
        setWait(Number(res.headers.get('Retry-After')) || 60)
      } else if (res.status === 409) setProblem('roomGone')
      else if (res.status === 400 && /ngày/i.test(data.error ?? '')) setProblem('badDates')
      else setProblem(apiError(data.error) ?? 'failed')
      setSending(false)
    } catch {
      setProblem('failed')
      setSending(false)
    }
  }

  const lines: SummaryLine[] = [
    {
      label: t('booking.common.roomPrice', { nights: nightsText }),
      sub:
        quote.weekendNights > 0 && rates.weekendPrice !== rates.weekdayPrice
          ? t('booking.common.breakdown', {
              weekday: quote.weekdayNights,
              weekdayPrice: money(rates.weekdayPrice),
              weekend: quote.weekendNights,
              weekendPrice: money(rates.weekendPrice),
            })
          : undefined,
      amount: quote.basePrice,
    },
    ...(quote.extraAdultCharge + quote.extraChildCharge > 0
      ? [{ label: t('booking.common.extraGuests'), amount: quote.extraAdultCharge + quote.extraChildCharge }]
      : []),
    ...quote.services.map((s) => ({ label: `${s.name} × ${s.quantity}`, amount: s.amount })),
    ...(coupon && coupon.discount > 0
      ? [{ label: t('booking.common.discount', { code: coupon.code }), amount: -coupon.discount, tone: 'ok' as const }]
      : []),
  ]
  const summary = (
    <StaySummary
      room={room}
      checkIn={stay.checkIn}
      checkOut={stay.checkOut}
      checkInTime={times.checkIn}
      checkOutTime={times.checkOut}
      nights={quote.nights}
      adults={stay.adults}
      childGuests={stay.children}
      lines={lines}
      total={discountedTotal}
      deposit={deposit ? { amount: depositAmount, paid: false } : null}
      note={vatRate ? t('booking.common.pricesIncludeVat', { rate: vatRate }) : t('booking.common.pricesIncludeTaxes')}
    />
  )

  const section = (n: string, title: string, children: React.ReactNode, lead?: string) => (
    <section className="border-t border-line pt-8 first:border-t-0 first:pt-0 lg:pt-10">
      <h2 className="flex items-baseline gap-3 font-site text-[24px] leading-tight text-fg lg:text-[28px]">
        <span className="font-mono text-[12px] font-medium text-muted">{n}</span>
        {title}
      </h2>
      {lead && <p className="mt-2 text-[14px] text-muted">{lead}</p>}
      <div className="mt-5">{children}</div>
    </section>
  )
  const field = (id: string, label: string, error: string | false, control: React.ReactNode, hint?: string, extra?: string) => (
    <div className="flex flex-col gap-2">
      <label htmlFor={id} className="text-[14px] font-medium text-fg">
        {label} {extra && <span className="font-normal text-muted">{extra}</span>}
      </label>
      {control}
      {error ? <span className="text-[13px] text-err">⚠ {error}</span> : hint ? <span className="text-[13px] text-muted">{hint}</span> : null}
    </div>
  )
  const problemText =
    problem === 'roomGone'
      ? tf('roomGone')
      : problem === 'badDates'
        ? tf('badDates')
        : problem === 'tooMany'
          ? tf('tooMany')
          : problem === 'failed'
            ? tf('failed')
            : problem
  const blocked = sending || problem === 'roomGone' || problem === 'badDates' || wait > 0
  const unitOf = (s: Service) => (s.priceType === 'PER_NIGHT' ? t('units.perNight') : s.priceType === 'PER_PERSON' || s.perPerson ? t('units.perPerson') : `/${t('units.once')}`)

  if (bookedCode) {
    return (
      <Container className="pt-12">
        <div role="status" className="max-w-[640px] border border-line bg-panel p-6 lg:p-8">
          <h1 className="font-site text-[30px] leading-tight text-fg">{t('booking.done.title', { hotel: property.name })}</h1>
          <p className="mt-3 text-[15px] text-fg/80">{t('booking.done.waitingLead', { hotel: property.name })}</p>
          <p className="mt-5 text-label uppercase text-muted">{t('booking.done.code')}</p>
          <p className="mt-1 font-mono text-[28px] font-medium text-fg">{bookedCode}</p>
        </div>
      </Container>
    )
  }

  return (
    <Container className="pt-8 lg:pt-12">
      <SiteLink path={backPath} className="text-[14px] font-medium text-acc hover:underline">
        {tf('back')}
      </SiteLink>
      <h1 className="mt-3 font-site text-[34px] leading-[1.1] text-fg lg:text-[52px]">{tf('title')}</h1>

      <div className="mt-8 grid gap-10 lg:grid-cols-[minmax(0,1fr)_440px] lg:gap-20">
        <details className="group border border-line bg-panel lg:hidden">
          <summary className="flex cursor-pointer list-none items-center justify-between px-5 py-4 text-[15px] font-medium [&::-webkit-details-marker]:hidden">
            {room.name}
            <span className="tabular-nums">{money(quote.total)}</span>
          </summary>
          <div className="border-t border-line">{summary}</div>
        </details>

        <form ref={formRef} onSubmit={submit} noValidate className="flex min-w-0 flex-col gap-8 lg:gap-10">
          {isPreview && (
            <div className="p-4 rounded-xl bg-amber-500/10 border border-amber-500/30 text-amber-800 dark:text-amber-200 text-sm font-semibold flex items-center gap-2">
              <span aria-hidden="true">⚠️</span>
              <span>Website đang ở chế độ xem trước (Chưa xuất bản). Hiện không nhận đơn đặt phòng thật.</span>
            </div>
          )}
          {problemText && (
            <p role="alert" className="border border-err/25 bg-err-soft px-4 py-3 text-[14px] leading-[1.55] text-fg">
              ⚠ {problemText}
              {problem === 'roomGone' && (
                <SiteLink path={backPath} className="ml-2 font-semibold underline">
                  {tf('backToRooms')}
                </SiteLink>
              )}
            </p>
          )}

          {section(
            '01',
            tf('guest'),
            <div className="flex flex-col gap-5">
              {field('bk-name', tf('name'), shown('name'), (
                <input id="bk-name" value={guest.name} onChange={(e) => setGuest((g) => ({ ...g, name: e.target.value }))} autoComplete="name" disabled={sending} className={inputClass(!!shown('name'))} />
              ))}
              <div className="grid gap-5 sm:grid-cols-2">
                {field('bk-phone', tf('phone'), shown('phone'), (
                  <input id="bk-phone" type="tel" inputMode="tel" value={guest.phone} onChange={(e) => setGuest((g) => ({ ...g, phone: e.target.value }))} autoComplete="tel" disabled={sending} className={inputClass(!!shown('phone'))} />
                ))}
                {field('bk-email', tf('email'), shown('email'), (
                  <input id="bk-email" type="email" inputMode="email" value={guest.email} onChange={(e) => setGuest((g) => ({ ...g, email: e.target.value }))} autoComplete="email" disabled={sending} className={inputClass(!!shown('email'))} />
                ), tf('emailHint'))}
              </div>
              {field('bk-note', tf('note'), false, (
                <textarea
                  id="bk-note"
                  value={guest.note}
                  onChange={(e) => setGuest((g) => ({ ...g, note: e.target.value }))}
                  rows={3}
                  maxLength={1000}
                  disabled={sending}
                  placeholder={tf('notePlaceholder')}
                  className={cn(inputClass(), 'h-auto py-3 leading-[1.6]')}
                />
              ), undefined, tf('optional'))}
            </div>,
          )}

          {(rates.breakfastSurcharge ?? 0) > 0 &&
            section(
              'PK',
              lang === 'en' ? 'Rate package' : 'Gói giá phòng',
              <div className="grid gap-3 sm:grid-cols-2">
                <button
                  type="button"
                  onClick={() => setRatePackage('ROOM_ONLY')}
                  className={cn(
                    'flex flex-col items-start gap-1 border p-4 text-left transition-colors',
                    ratePackage === 'ROOM_ONLY'
                      ? 'border-fg bg-fg/[0.04]'
                      : 'border-line hover:border-fg/40'
                  )}
                >
                  <span className="text-sm font-semibold text-fg">
                    {lang === 'en' ? 'Room only' : 'Chỉ phòng'}
                  </span>
                  <span className="text-xs text-muted">
                    {lang === 'en' ? 'Standard room rate' : 'Giá phòng tiêu chuẩn'}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => setRatePackage('WITH_BREAKFAST')}
                  className={cn(
                    'flex flex-col items-start gap-1 border p-4 text-left transition-colors',
                    ratePackage === 'WITH_BREAKFAST'
                      ? 'border-fg bg-fg/[0.04]'
                      : 'border-line hover:border-fg/40'
                  )}
                >
                  <span className="text-sm font-semibold text-fg">
                    {lang === 'en' ? 'Room + Breakfast' : 'Kèm bữa sáng'}
                  </span>
                  <span className="text-xs text-muted">
                    +{(rates.breakfastSurcharge ?? 0).toLocaleString('vi-VN')} ₫/{lang === 'en' ? 'night' : 'đêm'}
                  </span>
                </button>
              </div>
            )}

          {services.length > 0 &&
            section(
              '02',
              tf('services'),
              <div className="space-y-3.5">
                {services.map((s) => {
                  const n = qty[s.id] ?? 0
                  const isSelected = n > 0
                  const set = (v: number) => setQty((q) => ({ ...q, [s.id]: Math.max(0, Math.min(20, v)) }))
                  const IconComponent = serviceCategoryIcon(s.category)
                  return (
                    <div
                      key={s.id}
                      className={cn(
                        'flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-4 rounded-ctl border transition-all duration-200',
                        isSelected
                          ? 'border-acc bg-acc-soft/10 shadow-sm'
                          : 'border-line bg-panel hover:border-muted/50'
                      )}
                    >
                      <div className="flex items-start gap-3.5 min-w-0 flex-1">
                        {s.coverImage ? (
                          <div className="relative w-16 h-16 sm:w-20 sm:h-20 rounded-ctl overflow-hidden shrink-0 border border-line bg-page">
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            <img src={s.coverImage} alt={s.name} className="w-full h-full object-cover" />
                          </div>
                        ) : (
                          <div className="w-12 h-12 sm:w-14 sm:h-14 rounded-ctl flex items-center justify-center shrink-0 border border-line bg-fg/5 text-acc">
                            <IconComponent className="w-6 h-6" />
                          </div>
                        )}

                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-2 flex-wrap">
                            <h3 className="text-[15px] font-semibold text-fg">{s.name}</h3>
                            {s.category && (
                              <span className="text-[11px] font-medium px-2 py-0.5 rounded-full bg-fg/5 text-muted border border-line">
                                {serviceCategoryLabel(s.category, tf)}
                              </span>
                            )}
                            {s.leadTimeHours && s.leadTimeHours > 0 ? (
                              <span className="inline-flex items-center gap-1 text-[11px] text-warn bg-warn-soft/60 px-2 py-0.5 rounded-full">
                                <Clock className="w-3 h-3" />
                                {tf('leadTimeWarning', { hours: s.leadTimeHours })}
                              </span>
                            ) : null}
                          </div>

                          {s.description && (
                            <p className="mt-1 text-[13px] text-muted leading-relaxed line-clamp-2">
                              {s.description}
                            </p>
                          )}

                          <div className="mt-2 flex items-center gap-2">
                            <span className="text-[14px] font-bold text-fg tabular-nums">
                              {money(s.price)}
                            </span>
                            <span className="text-[12px] text-muted">
                              {unitOf(s)}
                            </span>
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center justify-between sm:justify-end gap-3 shrink-0 pt-2 sm:pt-0 border-t sm:border-t-0 border-line/60">
                        {isSelected ? (
                          <div className="flex items-center gap-2">
                            <div className="flex h-10 items-center border border-acc rounded-ctl bg-panel overflow-hidden shadow-xs">
                              <button
                                type="button"
                                onClick={() => set(n - 1)}
                                disabled={sending}
                                aria-label={tf('fewer', { name: s.name })}
                                className="h-full w-9 flex items-center justify-center text-fg hover:bg-fg/5 active:bg-fg/10 transition-colors disabled:opacity-40"
                              >
                                <Minus className="w-3.5 h-3.5" />
                              </button>
                              <span className="w-10 text-center text-[14px] font-bold text-acc tabular-nums">
                                {n}
                              </span>
                              <button
                                type="button"
                                onClick={() => set(n + 1)}
                                disabled={sending || n >= 20}
                                aria-label={tf('more', { name: s.name })}
                                className="h-full w-9 flex items-center justify-center text-fg hover:bg-fg/5 active:bg-fg/10 transition-colors"
                              >
                                <Plus className="w-3.5 h-3.5" />
                              </button>
                            </div>
                            <span className="text-xs font-semibold text-acc tabular-nums min-w-[70px] text-right">
                              = {money(s.price * n)}
                            </span>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => set(1)}
                            disabled={sending}
                            className="inline-flex items-center gap-1.5 h-10 px-4 rounded-ctl border border-line bg-panel hover:border-acc hover:text-acc text-[13px] font-medium text-fg transition-colors"
                          >
                            <Plus className="w-4 h-4" />
                            <span>{tf('addService')}</span>
                          </button>
                        )}
                      </div>
                    </div>
                  )
                })}
              </div>,
              tf('servicesLead', { hotel: property.name }),
            )}

          {policies.length > 0 &&
            section(
              services.length > 0 ? '03' : '02',
              tf('policies'),
              <dl className="border-t border-line">
                {policies.map((p) => (
                  <div key={p.title} className="grid gap-1 border-b border-line py-4 sm:grid-cols-[200px_minmax(0,1fr)] sm:gap-6">
                    <dt className="text-[14.5px] font-medium text-fg">{p.title}</dt>
                    <dd className="text-[14.5px] leading-[1.6] text-fg/80">{p.text}</dd>
                  </div>
                ))}
              </dl>,
            )}

          {section(
            String(1 + (services.length > 0 ? 1 : 0) + (policies.length > 0 ? 1 : 0) + 1).padStart(2, '0'),
            tf('couponTitle'),
            <div className="flex flex-col gap-3">
              {coupon ? (
                <div className="flex flex-wrap items-center justify-between gap-3 border border-ok/30 bg-ok-soft/40 px-4 py-3">
                  <p role="status" className="text-[14px] font-medium text-ok">
                    ✓ {tf('couponApplied', { code: coupon.code, amount: money(coupon.discount) })}
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      validatedTotal.current = null
                      setCoupon(null)
                      setCouponInput('')
                      setCouponError(null)
                    }}
                    disabled={sending || couponChecking}
                    className="text-[13.5px] font-medium text-fg underline underline-offset-2 disabled:opacity-50"
                  >
                    {tf('couponRemove')}
                  </button>
                </div>
              ) : (
                <div className="flex gap-2">
                  <input
                    id="bk-coupon"
                    value={couponInput}
                    onChange={(e) => {
                      setCouponInput(e.target.value)
                      if (couponError) setCouponError(null)
                    }}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault()
                        void submitCoupon()
                      }
                    }}
                    placeholder={tf('couponPlaceholder')}
                    autoComplete="off"
                    spellCheck={false}
                    disabled={sending || couponChecking}
                    aria-label={tf('couponTitle')}
                    className={cn(inputClass(!!couponError), 'uppercase placeholder:normal-case')}
                  />
                  <button
                    type="button"
                    onClick={() => void submitCoupon()}
                    disabled={!couponInput.trim() || couponChecking || sending}
                    className="h-12 shrink-0 border border-ink bg-panel px-5 text-[14px] font-medium text-fg hover:bg-ink hover:text-on-ink disabled:opacity-50"
                  >
                    {couponChecking ? tf('couponApplying') : tf('couponApply')}
                  </button>
                </div>
              )}
              {couponChecking && coupon ? (
                <p aria-live="polite" className="text-[13px] text-muted">
                  {tf('couponStale')}
                </p>
              ) : null}
              {couponError && !coupon ? (
                <p role="alert" className="text-[13px] text-err">
                  ⚠ {couponError}
                </p>
              ) : null}
            </div>,
          )}

          {section(
            String(1 + (services.length > 0 ? 1 : 0) + (policies.length > 0 ? 1 : 0) + 2).padStart(2, '0'),
            tf('payment'),
            <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4 sm:gap-6 border border-ink bg-panel p-5 ring-1 ring-ink lg:p-6">
              <div className="flex gap-4">
                <span aria-hidden className="mt-1 flex h-5 w-5 flex-none items-center justify-center rounded-full border border-ink">
                  <span className="h-2.5 w-2.5 rounded-full bg-ink" />
                </span>
                <div>
                  <p className="text-[16px] font-semibold text-fg">
                    {deposit ? tf(deposit.mode === 'MANUAL' ? 'depositTitleManual' : 'depositTitle') : tf('hotelTitle')}
                  </p>
                  <p className="mt-1.5 max-w-[500px] text-[14px] leading-[1.6] text-fg/80">
                    {deposit ? (
                      <>
                        {tf(deposit.mode === 'MANUAL' ? 'depositTextManual' : 'depositText', { percent: deposit.percent })}
                        {deposit.deadlineMinutes > 0 && <> {tf('depositDeadline', { minutes: deposit.deadlineMinutes })}</>}
                      </>
                    ) : (
                      tf('hotelText')
                    )}
                  </p>
                </div>
              </div>
              <p className="flex-none sm:text-right pt-3 sm:pt-0 border-t sm:border-t-0 border-line/60">
                <span className="block text-[12.5px] text-muted">{deposit ? tf('depositToday') : tf('payToday')}</span>
                <span className="text-[18px] font-semibold tabular-nums">{money(depositAmount)}</span>
              </p>
            </div>,
          )}

          {tried && errorCount > 0 && <p role="alert" className="bg-err-soft px-4 py-3 text-[14px] font-medium text-err">⚠ {tf('summary', { count: errorCount })}</p>}

          <label className="flex items-start gap-2.5 text-[13.5px] leading-[1.5] text-fg/80 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={marketingConsent}
              onChange={(e) => setMarketingConsent(e.target.checked)}
              disabled={sending}
              className="mt-1 h-4 w-4 rounded border-line accent-fg"
            />
            <span>
              {lang === 'en'
                ? 'I would like to receive promotional offers from the hotel via Email / Zalo (optional).'
                : 'Tôi muốn nhận thông tin ưu đãi và khuyến mãi từ khách sạn qua Email / Zalo (không bắt buộc).'}
            </span>
          </label>

          <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:gap-6">
            <button
              type="submit"
              disabled={blocked || isPreview}
              title={isPreview ? 'Chưa xuất bản, không nhận đơn' : undefined}
              className={cn(
                "h-14 px-9 text-[15px] font-medium transition-colors w-full sm:w-auto",
                isPreview
                  ? "bg-fg/10 text-muted cursor-not-allowed border border-line"
                  : "bg-ink text-on-ink hover:bg-ink/90 disabled:bg-muted"
              )}
            >
              {isPreview
                ? 'Chưa xuất bản, không nhận đơn'
                : sending
                  ? tf('sending')
                  : wait > 0
                    ? tf('retryIn', { time: `${Math.floor(wait / 60)}:${String(wait % 60).padStart(2, '0')}` })
                    : deposit
                      ? tf('submitDeposit', { amount: money(depositAmount) })
                      : tf('submitHotel')}
            </button>
            <p className="max-w-[400px] text-[13px] leading-[1.55] text-muted">{tf('agree')}</p>
          </div>

          <p className="text-[12.5px] leading-[1.6] text-muted">
            {lang === 'en' ? (
              <>
                By submitting this reservation, you acknowledge that {property.name} (Data Controller) and DIGISO (Data Processor) will process your personal data to confirm and manage your stay in accordance with{' '}
                <SiteLink path="/chinh-sach-bao-mat" className="underline underline-offset-2 text-fg hover:text-acc">
                  Privacy Policy
                </SiteLink>{' '}
                (Law No. 91/2025/QH15 &amp; Decree 356/2025/ND-CP).
              </>
            ) : (
              <>
                Bằng việc gửi yêu cầu đặt phòng, quý khách xác nhận đã đọc và đồng ý cho {property.name} (Bên kiểm soát dữ liệu) và DIGISO (Bên xử lý dữ liệu) thu thập, xử lý thông tin cá nhân để xác nhận đặt phòng theo{' '}
                <SiteLink path="/chinh-sach-bao-mat" className="underline underline-offset-2 text-fg hover:text-acc">
                  Chính sách bảo mật
                </SiteLink>{' '}
                (Luật Bảo vệ dữ liệu cá nhân 91/2025/QH15 &amp; Nghị định 356/2025/NĐ-CP).
              </>
            )}
          </p>
        </form>

        <div className="hidden lg:block">
          <div className="sticky top-28">{summary}</div>
        </div>
      </div>
    </Container>
  )
}
