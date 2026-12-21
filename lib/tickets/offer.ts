import { buyerFeeQuote } from './buyer-fee'
import { feeUnitsPerPurchase, ticketsIssuedPerPurchase } from './bundle'
import { allInBreakdown, formatCents, type PricedTier } from './money'
import { publicVisible } from './visibility'

export type OfferTier = PricedTier & {
  reason: string | null
  requiresAccessCode: boolean
  kind?: string
}

export type FromPriceTier = PricedTier & {
  kind?: string
  admits?: number | null
  bundleSize?: number | null
  isTable?: boolean | null
}

type FeeTier = {
  priceCents: number
  currency?: string
  admits?: number | null
  bundleSize?: number | null
  isTable?: boolean | null
}

/** Checkout quote for one purchase of this tier. Tables pass six fee units and one QR code. */
export function tierFeeQuote(tier: FeeTier) {
  const face = allInBreakdown(tier.priceCents).allInCents
  return buyerFeeQuote(face, feeUnitsPerPurchase(tier))
}

/**
 * Price used for a group's "from" line.
 * A bundle is the all-in total divided by tickets issued.
 * A table is one unit, so this stays the full table all-in price.
 */
export function unitFromCents(tier: FeeTier): number {
  const issued = ticketsIssuedPerPurchase(tier)
  return Math.round(tierFeeQuote(tier).totalCents / issued)
}

/** Sheet row: "$167.15 incl. $17.15 fees" for one purchase. */
export function tierFeeLabel(tier: FeeTier): string {
  const quote = tierFeeQuote(tier)
  const currency = tier.currency ?? 'usd'
  if (quote.totalCents === 0) return 'Free'
  if (quote.feeCents <= 0) return formatCents(quote.totalCents, currency)
  return `${formatCents(quote.totalCents, currency)} incl. ${formatCents(quote.feeCents, currency)} fees`
}

/**
 * Lowest per-person all-in among on-sale public tiers, bundles included.
 * For a tier that issues N tickets, that is buyerFeeQuote(face, N) / N,
 * rounded to the nearest cent. A table is not divided: the fee counts six guests
 * and the from price stays the full table total.
 * Comp, door, staff, hidden, and sold-out tiers are skipped.
 */
export function publicFromCents(tiers: readonly FromPriceTier[]): number | null {
  let best: number | null = null
  for (const tier of tiers) {
    if (tier.kind !== undefined && !publicVisible(tier.kind)) continue
    if (tier.visibility !== 'public' || !tier.onSale || tier.selectable <= 0) continue
    const perPerson = unitFromCents(tier)
    if (best === null || perPerson < best) best = perPerson
  }
  return best
}

export function buyOffer(input: {
  salesMode: string
  tiers: OfferTier[]
  fromCents: number | null
}): { label: string; enabled: boolean } {
  if (input.salesMode !== 'onsale') {
    const label = input.salesMode === 'registration_only' ? 'Registration only' : 'Not on sale'
    return { label, enabled: false }
  }
  if (input.fromCents !== null) {
    const currency = input.tiers.find((tier) => {
      if (tier.kind !== undefined && !publicVisible(tier.kind)) return false
      return tier.visibility === 'public' && tier.onSale && tier.selectable > 0
    })?.currency ?? 'usd'
    return {
      label: `Buy tickets from ${formatCents(input.fromCents, currency)}`,
      enabled: true,
    }
  }
  const publicTiers = input.tiers.filter((tier) => tier.visibility === 'public')
  if (publicTiers.some((tier) => tier.reason?.startsWith('Sale starts'))) {
    return { label: 'Coming soon', enabled: false }
  }
  if (publicTiers.length > 0) return { label: 'Sold out', enabled: false }
  if (input.tiers.some((tier) => tier.requiresAccessCode)) return { label: 'Buy tickets', enabled: true }
  return { label: 'Not on sale', enabled: false }
}

export type TierSaleState = 'available' | 'limited' | 'sold_out' | 'coming_soon' | 'closed'

const LIMITED_REMAINING = 8

export function tierSaleState(tier: {
  onSale: boolean
  selectable: number
  remaining: number
  reason: string | null
}): TierSaleState {
  if (tier.onSale && tier.selectable > 0) {
    return tier.remaining > 0 && tier.remaining <= LIMITED_REMAINING ? 'limited' : 'available'
  }
  if (tier.reason?.startsWith('Sale starts')) return 'coming_soon'
  if (tier.reason === 'Sold out' || tier.remaining <= 0) return 'sold_out'
  return 'closed'
}

export function tierSaleLabel(state: TierSaleState): string | null {
  if (state === 'limited') return 'Limited'
  if (state === 'sold_out') return 'Sold out'
  if (state === 'coming_soon') return 'Coming soon'
  if (state === 'closed') return 'Unavailable'
  return null
}
