import { feeTicketCount, feeUnitsPerPurchase, ticketsInBundle, ticketsToBundleQuantity } from './bundle'

export type SheetTier = {
  id: string
  priceCents: number
  bundleSize?: number | null
  admits?: number | null
  isTable?: boolean | null
  minPerOrder: number
  maxPerOrder: number
  selectable: number
}

export type PurchaseLimits = {
  minPurchases: number
  maxPurchases: number
}

/** Next stepper value, in tickets. `perBundle` is the pack size. Limits are bundle purchases. */
export function stepBundleTickets(
  currentTickets: number,
  perBundle: number,
  direction: 'add' | 'remove',
  limits: PurchaseLimits,
): number {
  const size = Math.max(perBundle, 1)
  const minTickets = Math.max(limits.minPurchases, 1) * size
  const maxTickets = Math.max(0, limits.maxPurchases) * size
  if (direction === 'add') {
    if (maxTickets < minTickets) return currentTickets
    if (currentTickets <= 0) return minTickets
    return Math.min(maxTickets, currentTickets + size)
  }
  if (currentTickets <= minTickets) return 0
  return Math.max(0, currentTickets - size)
}

export type SheetLine = {
  ticketTypeId: string
  tickets: number
  /** Whole bundles. This is the quantity the quote and checkout APIs accept. */
  bundleQuantity: number
  faceCents: number
  /** $2 units. Bundles use tickets issued. A table uses six guests per table. */
  feeUnits: number
}

export function selectionLines(tiers: SheetTier[], ticketsById: Record<string, number>): SheetLine[] {
  const lines: SheetLine[] = []
  for (const tier of tiers) {
    const tickets = ticketsById[tier.id] ?? 0
    if (tickets <= 0) continue
    const bundleQuantity = ticketsToBundleQuantity(tickets, ticketsInBundle(tier))
    if (bundleQuantity == null || bundleQuantity < 1) continue
    lines.push({
      ticketTypeId: tier.id,
      tickets,
      bundleQuantity,
      faceCents: tier.priceCents * bundleQuantity,
      feeUnits: feeTicketCount(bundleQuantity, feeUnitsPerPurchase(tier)),
    })
  }
  return lines
}

export function selectionTotals(lines: SheetLine[]): { faceCents: number; issuedTickets: number; feeUnits: number } {
  return {
    faceCents: lines.reduce((sum, line) => sum + line.faceCents, 0),
    issuedTickets: lines.reduce((sum, line) => sum + line.tickets, 0),
    feeUnits: lines.reduce((sum, line) => sum + line.feeUnits, 0),
  }
}

/**
 * The quote's ticketCount is fee units.
 * A bundle's fee units are the tickets issued, so a 2-pack quote (ticketCount 2)
 * matches a stepper of 2, not a purchase count of 1.
 * A table issues one ticket and the quote counts six guests.
 */
/** Sticky ticket button. Nothing selected yet reads "Select tickets". */
export function ticketButtonLabel(tickets: number, totalLabel: string | null): string {
  if (tickets < 1) return 'Select tickets'
  if (!totalLabel) return 'Continue'
  return `Continue · ${totalLabel}`
}

/** Why Continue stays put. Null means the buyer can open checkout. */
export function continueBlockReason(input: {
  tickets: number
  agreed: boolean
}): string | null {
  if (input.tickets < 1) return 'Select a ticket to continue.'
  if (!input.agreed) return 'Agree to the terms to continue.'
  return null
}

export function quoteMatchesIssuedTickets(
  quote: { subtotalCents: number; ticketCount: number } | null,
  totals: { faceCents: number; issuedTickets: number; feeUnits?: number },
  quoting: boolean,
): boolean {
  const units = totals.feeUnits ?? totals.issuedTickets
  return Boolean(
    quote
    && !quoting
    && totals.issuedTickets > 0
    && quote.subtotalCents === totals.faceCents
    && quote.ticketCount === units,
  )
}

/** Every ticket picked is $0 (like "Ladies free"). That order needs no card and no promo code. */
export function selectionIsFree(totals: { faceCents: number; issuedTickets: number }): boolean {
  return totals.issuedTickets > 0 && totals.faceCents === 0
}
