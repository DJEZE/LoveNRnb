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
 * Checkout charges the tier price as the unit amount and records buyerFeeCents as 0.
 * The included fee is therefore 0. Callers should display allInCents, not a second formula.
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

export function orderAllIn(lines: { priceCents: number; quantity: number }[]): {
  faceCents: number
  feeCents: number
  totalCents: number
} {
  let faceCents = 0
  let feeCents = 0
  let totalCents = 0
  for (const line of lines) {
    if (!Number.isInteger(line.quantity) || line.quantity < 0) {
      throw new Error('quantity must be a non-negative integer')
    }
    const quote = allInBreakdown(line.priceCents)
    const lineFee = quote.feeCents * line.quantity
    const lineTotal = quote.allInCents * line.quantity
    feeCents += lineFee
    totalCents += lineTotal
    faceCents += lineTotal - lineFee
  }
  return { faceCents, feeCents, totalCents }
}

export function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
}
