import { buyerFeeQuote, CARD_MIN_CHARGE_CENTS } from './buyer-fee'

export const PROMO_INVALID_ERROR = 'That promo code is no longer valid.'
export const FREE_TICKET_PROMO_ERROR = "Promo codes don't apply to free tickets."

export class PromoUnavailable extends Error {
  constructor(message = PROMO_INVALID_ERROR) {
    super(message)
    this.name = 'PromoUnavailable'
  }
}

export type PromoDiscountType = 'percent' | 'fixed'

export type PromoStatus = 'active' | 'scheduled' | 'expired' | 'off' | 'used_up'

export type PromoWrite = {
  code: string
  discountType: PromoDiscountType
  discountValue: number
  maxUses: number | null
  startsAt: Date | null
  expiresAt: Date | null
}

const CODE_PATTERN = /^[A-Z0-9][A-Z0-9-]{1,31}$/

export function parsePromoCode(raw: string): string | null {
  const code = raw.trim().toUpperCase()
  if (!CODE_PATTERN.test(code)) return null
  return code
}

export function promoStatus(code: {
  isActive: boolean
  startsAt: Date | null
  expiresAt: Date | null
  maxUses: number | null
  usedCount: number
}, now: Date): PromoStatus {
  if (!code.isActive) return 'off'
  if (code.expiresAt && code.expiresAt < now) return 'expired'
  if (code.startsAt && code.startsAt > now) return 'scheduled'
  if (code.maxUses !== null && code.usedCount >= code.maxUses) return 'used_up'
  return 'active'
}

export function promoDiscountCents(
  promo: { discountType: string; discountValue: number },
  faceCents: number,
): number {
  if (promo.discountType === 'percent') {
    return Math.floor(faceCents * promo.discountValue / 100)
  }
  return Math.min(promo.discountValue, faceCents)
}

export type PromoQuote = {
  originalFaceCents: number
  discountCents: number
  discountedFaceCents: number
  feeCents: number
  totalCents: number
}

/**
 * Discount comes off the face. The buyer fee is buyerFeeQuote on what is left.
 * A face of 0 is free: no service fee. A positive total under the card minimum
 * gives back just enough of the discount that the charge is at least 50 cents.
 */
export function promoQuote(input: {
  faceCents: number
  feeUnits: number
  promo: { discountType: string; discountValue: number }
}): PromoQuote {
  const faceCents = input.faceCents
  const feeUnits = input.feeUnits
  if (!Number.isInteger(faceCents) || faceCents < 0) {
    throw new Error('faceCents must be a non-negative integer')
  }
  if (!Number.isInteger(feeUnits) || feeUnits < 0) {
    throw new Error('feeUnits must be a non-negative integer')
  }

  let discountCents = Math.min(Math.max(promoDiscountCents(input.promo, faceCents), 0), faceCents)
  let discountedFaceCents = faceCents - discountCents
  let priced = priceFace(discountedFaceCents, feeUnits)
  if (priced.totalCents > 0 && priced.totalCents < CARD_MIN_CHARGE_CENTS) {
    while (discountedFaceCents < faceCents && priced.totalCents < CARD_MIN_CHARGE_CENTS) {
      discountedFaceCents += 1
      priced = priceFace(discountedFaceCents, feeUnits)
    }
    discountCents = faceCents - discountedFaceCents
  }

  return {
    originalFaceCents: faceCents,
    discountCents,
    discountedFaceCents,
    feeCents: priced.feeCents,
    totalCents: priced.totalCents,
  }
}

export function promoIsRedeemable(
  promo: {
    eventId: string
    isActive: boolean
    startsAt: Date | null
    expiresAt: Date | null
    maxUses: number | null
    usedCount: number
  },
  now: Date,
  eventId: string,
): boolean {
  if (promo.eventId !== eventId) return false
  return promoStatus(promo, now) === 'active'
}

function priceFace(faceCents: number, feeUnits: number): { feeCents: number; totalCents: number } {
  if (faceCents <= 0) return { feeCents: 0, totalCents: 0 }
  const quote = buyerFeeQuote(faceCents, feeUnits)
  return { feeCents: quote.feeCents, totalCents: quote.totalCents }
}

export function parsePromoWrite(input: {
  code?: unknown
  discountType?: unknown
  discountValue?: unknown
  maxUses?: unknown
  startsAt?: unknown
  expiresAt?: unknown
}): { ok: true; value: PromoWrite } | { ok: false; error: string } {
  const code = typeof input.code === 'string' ? parsePromoCode(input.code) : null
  if (!code) return { ok: false, error: 'Enter a code using letters, numbers, and hyphens.' }

  if (input.discountType !== 'percent' && input.discountType !== 'fixed') {
    return { ok: false, error: 'discountType must be "percent" or "fixed"' }
  }

  const discountValue = wholeNumber(input.discountValue)
  if (discountValue === null) return { ok: false, error: 'Discount must be a whole number.' }
  if (input.discountType === 'percent' && (discountValue < 1 || discountValue > 100)) {
    return { ok: false, error: 'Percent must be from 1 to 100.' }
  }
  if (input.discountType === 'fixed' && discountValue < 1) {
    return { ok: false, error: 'Amount must be at least 1 cent.' }
  }

  const maxUses = optionalWholeNumber(input.maxUses)
  if (!maxUses.ok) return maxUses
  if (maxUses.value !== null && maxUses.value < 1) {
    return { ok: false, error: 'Max uses must be at least 1.' }
  }

  const startsAt = optionalDate(input.startsAt, 'Start')
  if (!startsAt.ok) return startsAt
  const expiresAt = optionalDate(input.expiresAt, 'End')
  if (!expiresAt.ok) return expiresAt
  if (startsAt.value && expiresAt.value && startsAt.value >= expiresAt.value) {
    return { ok: false, error: 'Start must be before the end.' }
  }

  return {
    ok: true,
    value: {
      code,
      discountType: input.discountType,
      discountValue,
      maxUses: maxUses.value,
      startsAt: startsAt.value,
      expiresAt: expiresAt.value,
    },
  }
}

function wholeNumber(value: unknown): number | null {
  if (typeof value !== 'number' || !Number.isInteger(value)) return null
  return value
}

function optionalWholeNumber(value: unknown): { ok: true; value: number | null } | { ok: false; error: string } {
  if (value === undefined || value === null || value === '') return { ok: true, value: null }
  const parsed = wholeNumber(value)
  if (parsed === null) return { ok: false, error: 'Max uses must be a whole number.' }
  return { ok: true, value: parsed }
}

function optionalDate(value: unknown, label: string): { ok: true; value: Date | null } | { ok: false; error: string } {
  if (value === undefined || value === null || value === '') return { ok: true, value: null }
  if (typeof value !== 'string') return { ok: false, error: `${label} is not a valid date.` }
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return { ok: false, error: `${label} is not a valid date.` }
  return { ok: true, value: date }
}
