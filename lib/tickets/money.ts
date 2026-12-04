export function formatCents(cents: number, currency = 'usd'): string {
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: currency.toUpperCase(),
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(cents / 100)
}

export function formatWhen(date: Date, timeZone: string): string {
  return new Intl.DateTimeFormat('en-US', {
    timeZone,
    weekday: 'long',
    month: 'long',
    day: 'numeric',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
    timeZoneName: 'short',
  }).format(date)
}

export type AllInQuote = {
  allInCents: number
  feeCents: number
}

/**
 * The tier price is the face amount. The order service fee is buyerFeeQuote, not this helper.
 */
export function allInBreakdown(priceCents: number): AllInQuote {
  if (!Number.isInteger(priceCents) || priceCents < 0) {
    throw new Error('priceCents must be a non-negative integer')
  }
  return { allInCents: priceCents, feeCents: 0 }
}

export type PricedTier = {
  priceCents: number
  currency?: string
  onSale: boolean
  selectable: number
  visibility: string
}

export function lowestAllIn(tiers: PricedTier[]): (AllInQuote & { currency: string }) | null {
  let best: (AllInQuote & { currency: string }) | null = null
  for (const tier of tiers) {
    if (tier.visibility !== 'public' || !tier.onSale || tier.selectable <= 0) continue
    const quote = allInBreakdown(tier.priceCents)
    if (!best || quote.allInCents < best.allInCents) {
      best = { ...quote, currency: tier.currency || 'usd' }
    }
  }
  return best
}

export function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
}
