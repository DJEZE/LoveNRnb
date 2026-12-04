import { formatCents, type PricedTier } from './money'

export type OfferTier = PricedTier & {
  reason: string | null
  requiresAccessCode: boolean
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
    const currency = input.tiers.find((tier) => tier.visibility === 'public' && tier.onSale)?.currency ?? 'usd'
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
