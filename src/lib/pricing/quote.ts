/**
 * The price of a stay, the same everywhere: the quote on the public site,
 * the staff's estimate, and what a booking or an extension is charged
 * (src/lib/bookings/create-booking.ts). Pure, so pages can import it too.
 *
 * - Room price: the room type's own weekday/weekend price, the one entered
 *   on the "Hạng phòng" page. A room type without a price is not bookable:
 *   it used to be charged the property's "Bảng giá" price, set once from
 *   the first room type, so a Deluxe could be billed at Standard's rate.
 * - Surcharges per extra adult/child per night: the room type's when set,
 *   otherwise the property's "Bảng giá" (extra adults are those above the
 *   room's base occupancy).
 * - Weekend nights are those starting on a Friday or Saturday, Vietnam time ("Giá cuối tuần (Thứ 6 & Thứ 7)").
 * - Prices include VAT (Part 6): nothing is added on top.
 */

export interface SeasonalRateRule {
  id: string
  name: string
  /** YYYY-MM-DD (e.g. Tet) or MM-DD (recurring annual holiday like 04-30, 09-02, 12-24) */
  startDate: string
  endDate: string
  price: number
}

export type RatePackage = 'ROOM_ONLY' | 'WITH_BREAKFAST'

export interface Rates {
  weekdayPrice: number
  weekendPrice: number
  extraAdultPrice: number
  extraChildPrice: number
  seasonalRates?: SeasonalRateRule[]
  breakfastSurcharge?: number
  longStayDiscountPercent?: number
  longStayMinNights?: number
}

type PriceRow = {
  weekdayPrice: number
  weekendPrice: number
  extraAdultPrice?: number
  extraChildPrice?: number
  seasonalRates?: unknown
  breakfastSurcharge?: number | null
  longStayDiscountPercent?: number | null
  longStayMinNights?: number | null
}

export function parseSeasonalRates(raw: unknown): SeasonalRateRule[] {
  if (!Array.isArray(raw)) return []
  const validDate = /^(?:\d{4}-)?\d{2}-\d{2}$/
  return raw
    .filter(
      (r): r is SeasonalRateRule =>
        Boolean(r) &&
        typeof r === 'object' &&
        typeof (r as any).name === 'string' &&
        typeof (r as any).startDate === 'string' &&
        typeof (r as any).endDate === 'string' &&
        validDate.test((r as any).startDate) &&
        validDate.test((r as any).endDate) &&
        typeof (r as any).price === 'number' &&
        (r as any).price > 0
    )
    .map((r) => ({
      id: typeof r.id === 'string' && r.id ? r.id : `${r.startDate}-${r.endDate}`,
      name: r.name.trim(),
      startDate: r.startDate,
      endDate: r.endDate,
      price: Math.round(r.price),
    }))
}

/**
 * A room type's rates from its newest price row, the property's surcharges
 * as fallback. null when the room type has no price: it cannot be booked.
 */
export function ratesFrom(row: PriceRow | null | undefined, propertyDefaults?: Partial<Rates> | null): Rates | null {
  if (!row || !(row.weekdayPrice > 0)) return null
  const seasonalRates = parseSeasonalRates(row.seasonalRates)
  const breakfastSurcharge = row.breakfastSurcharge && row.breakfastSurcharge > 0 ? row.breakfastSurcharge : 0
  const longStayDiscountPercent =
    row.longStayDiscountPercent && row.longStayDiscountPercent > 0
      ? Math.min(90, row.longStayDiscountPercent)
      : 0
  const longStayMinNights = row.longStayMinNights && row.longStayMinNights >= 2 ? row.longStayMinNights : 3

  return {
    weekdayPrice: row.weekdayPrice,
    weekendPrice: row.weekendPrice > 0 ? row.weekendPrice : row.weekdayPrice,
    extraAdultPrice: row.extraAdultPrice && row.extraAdultPrice > 0 ? row.extraAdultPrice : propertyDefaults?.extraAdultPrice ?? 0,
    extraChildPrice: row.extraChildPrice && row.extraChildPrice > 0 ? row.extraChildPrice : propertyDefaults?.extraChildPrice ?? 0,
    ...(seasonalRates.length > 0 && { seasonalRates }),
    ...(breakfastSurcharge > 0 && { breakfastSurcharge }),
    ...(longStayDiscountPercent > 0 && { longStayDiscountPercent, longStayMinNights }),
  }
}

const DAY = 24 * 60 * 60 * 1000
const VN_OFFSET = 7 * 60 * 60 * 1000

/**
 * A night starting on date: returns true if it is a weekend night (Vietnam time).
 * In Vietnamese hospitality and Digistay UI ("Giá cuối tuần (Thứ 6 & Thứ 7)"):
 * - Friday night (day 5) and Saturday night (day 6) are weekend nights.
 * - Sunday night (day 0) is a regular weekday night (guests check out Monday morning for work).
 */
export function isWeekendNight(date: Date): boolean {
  const day = new Date(date.getTime() + VN_OFFSET).getUTCDay()
  return day === 5 || day === 6
}

/** Nights between two dates, and how many start on a weekend (Vietnam time). */
export function nightsOf(checkIn: Date, checkOut: Date) {
  const nights = Math.max(0, Math.round((checkOut.getTime() - checkIn.getTime()) / DAY))
  let weekend = 0
  for (let i = 0; i < nights; i++) {
    if (isWeekendNight(new Date(checkIn.getTime() + i * DAY))) {
      weekend++
    }
  }
  return { nights, weekendNights: weekend, weekdayNights: nights - weekend }
}

export function vnDateKey(date: Date): string {
  const vn = new Date(date.getTime() + VN_OFFSET)
  const y = vn.getUTCFullYear()
  const m = String(vn.getUTCMonth() + 1).padStart(2, '0')
  const d = String(vn.getUTCDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}

function matchesSeasonalRule(ymd: string, rule: SeasonalRateRule): boolean {
  const md = ymd.slice(5)
  if (rule.startDate.length === 5 && rule.endDate.length === 5) {
    if (rule.startDate <= rule.endDate) {
      return md >= rule.startDate && md <= rule.endDate
    }
    // Wrap-around e.g. 12-28 to 01-03
    return md >= rule.startDate || md <= rule.endDate
  }
  if (rule.startDate.length === 10 && rule.endDate.length === 10) {
    return ymd >= rule.startDate && ymd <= rule.endDate
  }
  return false
}

export function seasonalPriceForNight(date: Date, rules?: SeasonalRateRule[]): number | null {
  if (!rules || rules.length === 0) return null
  const ymd = vnDateKey(date)
  let best: number | null = null
  for (const rule of rules) {
    if (rule.price > 0 && matchesSeasonalRule(ymd, rule)) {
      if (best === null || rule.price > best) best = rule.price
    }
  }
  return best
}

export interface StayQuote {
  nights: number
  weekdayNights: number
  weekendNights: number
  seasonalNights: number
  longStayDiscount: number
  breakfastCharge: number
  /** room price for all nights (after seasonal rate, long-stay discount, and package) */
  basePrice: number
  extraAdults: number
  extraChildren: number
  extraAdultCharge: number
  extraChildCharge: number
  /** surcharges and services */
  extraCharges: number
  services: ServiceLine[]
  total: number
}

export interface ServiceLine {
  serviceId: string
  name: string
  quantity: number
  amount: number
}

export interface PricedService {
  id: string
  name: string
  price: number
  /** FIXED, PER_NIGHT or PER_PERSON */
  priceType: string
  perPerson: boolean
}

/** One service: × nights when per night, × guests when per person. */
export function serviceAmount(service: PricedService, quantity: number, nights: number, guests: number) {
  const perNight = service.priceType === 'PER_NIGHT' ? Math.max(1, nights) : 1
  const perGuest = service.priceType === 'PER_PERSON' || service.perPerson ? Math.max(1, guests) : 1
  return Math.round(service.price * Math.max(1, quantity) * perNight * perGuest)
}

export function quoteStay(input: {
  rates: Rates
  checkIn: Date
  checkOut: Date
  numAdults: number
  numChildren: number
  /** guests included in the room price */
  baseOccupancy: number
  ratePackage?: RatePackage
  services?: { service: PricedService; quantity: number }[]
}): StayQuote {
  const { nights, weekdayNights, weekendNights } = nightsOf(input.checkIn, input.checkOut)
  let roomSubtotal = 0
  let seasonalNights = 0
  for (let i = 0; i < nights; i++) {
    const nightDate = new Date(input.checkIn.getTime() + i * DAY)
    const seasonal = seasonalPriceForNight(nightDate, input.rates.seasonalRates)
    if (seasonal !== null) {
      roomSubtotal += seasonal
      seasonalNights++
    } else {
      roomSubtotal += isWeekendNight(nightDate) ? input.rates.weekendPrice : input.rates.weekdayPrice
    }
  }

  const minNights = input.rates.longStayMinNights ?? 3
  const discountPct = input.rates.longStayDiscountPercent ?? 0
  const longStayDiscount =
    nights >= minNights && discountPct > 0 ? Math.round((roomSubtotal * discountPct) / 100) : 0
  const breakfastCharge =
    input.ratePackage === 'WITH_BREAKFAST' && (input.rates.breakfastSurcharge ?? 0) > 0
      ? Math.round((input.rates.breakfastSurcharge ?? 0) * nights)
      : 0
  const basePrice = Math.max(0, roomSubtotal - longStayDiscount) + breakfastCharge

  const extraAdults = Math.max(0, input.numAdults - input.baseOccupancy)
  const extraChildren = Math.max(0, input.numChildren)
  const extraAdultCharge = extraAdults * input.rates.extraAdultPrice * nights
  const extraChildCharge = extraChildren * input.rates.extraChildPrice * nights
  const guests = input.numAdults + input.numChildren
  const services = (input.services ?? []).map(({ service, quantity }) => ({
    serviceId: service.id,
    name: service.name,
    quantity: Math.max(1, quantity),
    amount: serviceAmount(service, quantity, nights, guests),
  }))
  const servicesTotal = services.reduce((sum, s) => sum + s.amount, 0)
  const extraCharges = extraAdultCharge + extraChildCharge + servicesTotal
  return {
    nights,
    weekdayNights,
    weekendNights,
    seasonalNights,
    longStayDiscount,
    breakfastCharge,
    basePrice,
    extraAdults,
    extraChildren,
    extraAdultCharge,
    extraChildCharge,
    extraCharges,
    services,
    total: basePrice + extraCharges,
  }
}

/**
 * The deposit a guest pays online (Policy.onlineDepositPercent): that share
 * of the total, rounded up to the next 1,000 ₫, never more than the total.
 * 0 when the hotel takes none.
 */
export function depositFor(total: number, percent: number): number {
  if (!(percent > 0) || !(total > 0)) return 0
  const share = Math.ceil((total * Math.min(percent, 100)) / 100 / 1000) * 1000
  return Math.min(Math.round(total), share)
}
