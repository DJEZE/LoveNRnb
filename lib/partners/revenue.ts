/**
 * Venue revenue sharing. Pure functions, integer cents, percentages in basis points (5000 = 50%).
 * Nothing here moves money: it only works out who owes whom, for an admin to approve.
 */

export type BarTier = { thresholdCents: number; bps: number }

export type VenueExpense = {
  label: string
  cents: number
  /** organizer = Fifty Hospitality paid it and the venue reimburses; venue = the venue paid it directly (shown only). */
  paidBy: 'organizer' | 'venue'
}

export type AgreementTerms = {
  /** Venue's share of online ticket revenue. */
  onlineVenueBps: number
  /** Venue's share of door admission revenue (platform door sales and reported door money). */
  doorVenueBps: number
  /** none: no bar commission. flat: the highest tier reached applies to ALL bar sales. progressive: each tier's rate applies to the sales above its threshold. */
  barMethod: 'none' | 'flat' | 'progressive'
  /** Commission the venue pays the organizer on bar sales. */
  barTiers: BarTier[]
  /** Fixed rental the organizer pays the venue. */
  rentalFeeCents: number
  /** Minimum ticket share guaranteed to the venue. 0 = none. */
  guaranteeCents: number
  venueExpenses: VenueExpense[]
  /** shared: card processing fees come off the top before the split. organizer / venue: that side bears them. */
  processingFees: 'shared' | 'organizer' | 'venue'
  notes?: string
}

export const EMPTY_TERMS: AgreementTerms = {
  onlineVenueBps: 0,
  doorVenueBps: 0,
  barMethod: 'none',
  barTiers: [],
  rentalFeeCents: 0,
  guaranteeCents: 0,
  venueExpenses: [],
  processingFees: 'shared',
}

function int(value: unknown, min = 0, max = Number.MAX_SAFE_INTEGER): number {
  const n = typeof value === 'number' ? value : Number(value)
  if (!Number.isFinite(n)) return min
  return Math.min(max, Math.max(min, Math.round(n)))
}

/** Reads stored or submitted terms defensively. Unknown values fall back to safe defaults. */
export function parseTerms(raw: unknown): AgreementTerms {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>
  const tiers = Array.isArray(r.barTiers) ? r.barTiers : []
  const expenses = Array.isArray(r.venueExpenses) ? r.venueExpenses : []
  return {
    onlineVenueBps: int(r.onlineVenueBps, 0, 10_000),
    doorVenueBps: int(r.doorVenueBps, 0, 10_000),
    barMethod: r.barMethod === 'flat' || r.barMethod === 'progressive' ? r.barMethod : 'none',
    barTiers: tiers
      .map((t) => ({ thresholdCents: int((t as BarTier)?.thresholdCents), bps: int((t as BarTier)?.bps, 0, 10_000) }))
      .filter((t) => t.bps > 0)
      .sort((a, b) => a.thresholdCents - b.thresholdCents),
    rentalFeeCents: int(r.rentalFeeCents),
    guaranteeCents: int(r.guaranteeCents),
    venueExpenses: expenses
      .map((e) => {
        const x = (e ?? {}) as Partial<VenueExpense>
        return { label: String(x.label ?? '').slice(0, 80) || 'Expense', cents: int(x.cents), paidBy: x.paidBy === 'venue' ? 'venue' : 'organizer' } as VenueExpense
      })
      .filter((e) => e.cents > 0),
    processingFees: r.processingFees === 'organizer' || r.processingFees === 'venue' ? r.processingFees : 'shared',
    notes: typeof r.notes === 'string' ? r.notes.slice(0, 1000) : undefined,
  }
}

/** DJEZE & FRIENDS at Bald Kitty, as signed. Applied only when an admin attaches it to an event. */
export const DJEZE_AND_FRIENDS_TERMS: AgreementTerms = {
  onlineVenueBps: 5000,
  doorVenueBps: 5000,
  barMethod: 'flat',
  barTiers: [
    { thresholdCents: 500_000, bps: 500 },
    { thresholdCents: 1_000_000, bps: 1000 },
    { thresholdCents: 1_500_000, bps: 1500 },
  ],
  rentalFeeCents: 0,
  guaranteeCents: 0,
  venueExpenses: [{ label: 'DJ budget', cents: 50_000, paidBy: 'organizer' }],
  processingFees: 'shared',
}

function pct(cents: number, bps: number): number {
  return Math.round((cents * bps) / 10_000)
}

/** Bar commission owed to the organizer. */
export function barCommission(barSalesCents: number, method: AgreementTerms['barMethod'], tiers: BarTier[]): number {
  const sales = Math.max(0, Math.round(barSalesCents))
  const sorted = [...tiers].sort((a, b) => a.thresholdCents - b.thresholdCents)
  if (method === 'none' || sales === 0 || sorted.length === 0) return 0
  if (method === 'flat') {
    let rate = 0
    for (const tier of sorted) if (sales >= tier.thresholdCents) rate = tier.bps
    return pct(sales, rate)
  }
  let total = 0
  sorted.forEach((tier, i) => {
    const upper = sorted[i + 1]?.thresholdCents ?? Infinity
    const slice = Math.min(sales, upper) - tier.thresholdCents
    if (slice > 0) total += pct(slice, tier.bps)
  })
  return total
}

export type SettlementFigures = {
  /** Online ticket sales after discounts and refunds, without buyer fees (those are the platform's, not shared). */
  onlineNetCents: number
  /** Door sales taken through the platform (Tap to Pay), after refunds. */
  platformDoorNetCents: number
  onlineProcessingFeeCents: number
  doorProcessingFeeCents: number
  /** Door money taken outside the platform. collectedBy says who is holding it. */
  externalDoor: { cents: number; collectedBy: 'venue' | 'organizer' }[]
  barSalesCents: number
  /** Approved deductions taken off the ticket pool before the split. */
  deductionCents: number
  /** Approved adjustments. Positive = in the venue's favour. */
  adjustmentCents: number
}

export type SettlementResult = {
  onlineDistributableCents: number
  doorDistributableCents: number
  totalDistributableCents: number
  venueTicketShareCents: number
  organizerTicketShareCents: number
  guaranteeTopUpCents: number
  barCommissionCents: number
  rentalFeeCents: number
  venueReimbursesCents: number
  adjustmentCents: number
  processingFeeCents: number
  /** Positive: organizer pays the venue. Negative: venue pays the organizer. */
  netToVenueCents: number
  totalCents: number
  payingParty: 'organizer' | 'venue' | 'none'
  receivingParty: 'organizer' | 'venue' | 'none'
}

export function computeSettlement(terms: AgreementTerms, f: SettlementFigures): SettlementResult {
  const shared = terms.processingFees === 'shared'
  const fees = Math.max(0, f.onlineProcessingFeeCents) + Math.max(0, f.doorProcessingFeeCents)
  const externalDoorTotal = f.externalDoor.reduce((s, d) => s + Math.max(0, d.cents), 0)
  const venueHeldDoor = f.externalDoor.filter((d) => d.collectedBy === 'venue').reduce((s, d) => s + Math.max(0, d.cents), 0)

  const online = Math.max(0, f.onlineNetCents - (shared ? Math.max(0, f.onlineProcessingFeeCents) : 0) - Math.max(0, f.deductionCents))
  const door = Math.max(0, f.platformDoorNetCents + externalDoorTotal - (shared ? Math.max(0, f.doorProcessingFeeCents) : 0))

  let venueShare = pct(online, terms.onlineVenueBps) + pct(door, terms.doorVenueBps)
  if (terms.processingFees === 'venue') venueShare -= fees
  const guaranteeTopUp = terms.guaranteeCents > venueShare ? terms.guaranteeCents - venueShare : 0
  venueShare += guaranteeTopUp
  const organizerShare = online + door - venueShare - (terms.processingFees === 'organizer' ? fees : 0)

  const bar = barCommission(f.barSalesCents, terms.barMethod, terms.barTiers)
  const reimburse = terms.venueExpenses.filter((e) => e.paidBy === 'organizer').reduce((s, e) => s + e.cents, 0)

  // The organizer holds online + platform door money (+ any outside door money it collected);
  // the venue holds the door money it collected and the bar.
  const netToVenue = venueShare - venueHeldDoor + terms.rentalFeeCents - bar - reimburse + f.adjustmentCents

  return {
    onlineDistributableCents: online,
    doorDistributableCents: door,
    totalDistributableCents: online + door,
    venueTicketShareCents: venueShare,
    organizerTicketShareCents: organizerShare,
    guaranteeTopUpCents: guaranteeTopUp,
    barCommissionCents: bar,
    rentalFeeCents: terms.rentalFeeCents,
    venueReimbursesCents: reimburse,
    adjustmentCents: f.adjustmentCents,
    processingFeeCents: fees,
    netToVenueCents: netToVenue,
    totalCents: Math.abs(netToVenue),
    payingParty: netToVenue > 0 ? 'organizer' : netToVenue < 0 ? 'venue' : 'none',
    receivingParty: netToVenue > 0 ? 'venue' : netToVenue < 0 ? 'organizer' : 'none',
  }
}

export const SETTLEMENT_STATUSES = ['pending', 'under_review', 'approved', 'partially_paid', 'paid', 'disputed'] as const
export type SettlementStatus = (typeof SETTLEMENT_STATUSES)[number]
export const SETTLEMENT_STATUS_LABEL: Record<SettlementStatus, string> = {
  pending: 'Pending',
  under_review: 'Under Review',
  approved: 'Approved',
  partially_paid: 'Partially Paid',
  paid: 'Paid',
  disputed: 'Disputed',
}

export function isSettlementStatus(value: unknown): value is SettlementStatus {
  return typeof value === 'string' && (SETTLEMENT_STATUSES as readonly string[]).includes(value)
}

export const EXTERNAL_KINDS = ['door_cash', 'door_card', 'bar', 'deduction', 'adjustment'] as const
export type ExternalKind = (typeof EXTERNAL_KINDS)[number]
export const EXTERNAL_KIND_LABEL: Record<ExternalKind, string> = {
  door_cash: 'Cash door',
  door_card: 'Outside card reader (door)',
  bar: 'Bar sales',
  deduction: 'Deduction',
  adjustment: 'Adjustment',
}

export function formatUsd(cents: number): string {
  const sign = cents < 0 ? '-' : ''
  return `${sign}$${(Math.abs(cents) / 100).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
}
