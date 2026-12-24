/** FIFTY FRIDAYS money rules. Pure functions, integer cents. */

export type BarTier = { fromCents: number; bps: number }
export type BarTerms = {
  /** unset until the owner confirms the contract: no commission is calculated before that. */
  method: 'unset' | 'full' | 'incremental'
  tiers: BarTier[]
  /** Optional ceiling on the commission rate. null = none confirmed. */
  maxBps: number | null
}
export type Expense = { label: string; cents: number }

export const DEFAULT_BAR_TERMS: BarTerms = {
  // Confirmed by the owner: the rate applies to the whole bar total. No maximum was given.
  method: 'full',
  tiers: [
    { fromCents: 500_000, bps: 1000 }, { fromCents: 1_000_000, bps: 1500 }, { fromCents: 1_500_000, bps: 2000 },
    { fromCents: 2_000_000, bps: 2500 }, { fromCents: 2_500_000, bps: 3000 },
  ],
  maxBps: null,
}

export const DEFAULT_EXPENSES: Expense[] = [
  { label: 'Meta advertising', cents: 50_000 }, { label: 'Promo team lead', cents: 20_000 },
  { label: 'Door staffing', cents: 7_500 }, { label: 'DJ', cents: 0 }, { label: 'Promoter fixed payroll', cents: 0 },
]

export function parseBarTerms(raw: unknown): BarTerms {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Partial<BarTerms>
  const tiers = (Array.isArray(r.tiers) ? r.tiers : DEFAULT_BAR_TERMS.tiers)
    .filter((t) => Number.isInteger(t?.fromCents) && t.fromCents >= 0 && Number.isInteger(t?.bps) && t.bps >= 0 && t.bps <= 10_000)
    .sort((a, b) => a.fromCents - b.fromCents)
  return {
    method: r.method === 'full' || r.method === 'incremental' ? r.method : 'unset',
    tiers,
    maxBps: Number.isInteger(r.maxBps) && (r.maxBps as number) >= 0 && (r.maxBps as number) <= 10_000 ? (r.maxBps as number) : null,
  }
}

export function parseExpenses(raw: unknown): Expense[] {
  if (!Array.isArray(raw)) return DEFAULT_EXPENSES
  return raw.filter((e) => e && typeof e.label === 'string' && e.label.trim() && Number.isInteger(e.cents) && e.cents >= 0)
    .map((e) => ({ label: e.label.trim().slice(0, 60), cents: e.cents }))
}

/** null = cannot be known yet (no sales reported, or the contract method is not confirmed). */
export function barCommission(totalCents: number | null, terms: BarTerms): number | null {
  if (totalCents === null || terms.method === 'unset') return null
  const rate = (bps: number) => (terms.maxBps === null ? bps : Math.min(bps, terms.maxBps))
  if (terms.method === 'full') {
    const tier = terms.tiers.filter((t) => totalCents >= t.fromCents).at(-1)
    return tier ? Math.round((totalCents * rate(tier.bps)) / 10_000) : 0
  }
  return terms.tiers.reduce((sum, t, i) => {
    const slice = Math.min(totalCents, terms.tiers[i + 1]?.fromCents ?? Infinity) - t.fromCents
    return slice > 0 ? sum + Math.round((slice * rate(t.bps)) / 10_000) : sum
  }, 0)
}

export type PnlInput = {
  admissionCents: number
  /** Buyer fees collected minus Stripe's processing cost. */
  retainedFeesCents: number
  sectionFeesCents: number
  /** Commission owed on those section fees (not reversed). */
  promoterCommissionCents: number
  sectionBottleCents: number | null
  generalBarCents: number | null
  sponsorshipCents: number
  otherRevenueCents: number
  expenses: Expense[]
  barTerms: BarTerms
}

/**
 * Weekly P&L. Section fees that belong to promoters are a liability, not revenue: only the part that is not
 * owed to a promoter counts. Bar sales are the venue's money; only the commission counts.
 */
export function weeklyPnl(i: PnlInput) {
  const barTotal = i.sectionBottleCents === null && i.generalBarCents === null ? null : (i.sectionBottleCents ?? 0) + (i.generalBarCents ?? 0)
  const commission = barCommission(barTotal, i.barTerms)
  const retainedSection = Math.max(0, i.sectionFeesCents - i.promoterCommissionCents)
  const revenue = i.admissionCents + i.retainedFeesCents + retainedSection + (commission ?? 0) + i.sponsorshipCents + i.otherRevenueCents
  const expenses = i.expenses.reduce((s, e) => s + e.cents, 0)
  return { barTotalCents: barTotal, barCommissionCents: commission, retainedSectionCents: retainedSection, revenueCents: revenue, expensesCents: expenses, profitCents: revenue - expenses, complete: commission !== null }
}

/** Pending → earned → approved → paid. A refund reverses from any state. */
export const COMMISSION_NEXT: Record<string, string[]> = { pending: ['reversed'], earned: ['approved', 'reversed'], approved: ['paid', 'reversed'], paid: ['reversed'], reversed: [] }

export function usd(cents: number | null): string {
  if (cents === null) return '—'
  const abs = Math.abs(cents) / 100
  return `${cents < 0 ? '-' : ''}$${abs.toLocaleString('en-US', { minimumFractionDigits: cents % 100 ? 2 : 0, maximumFractionDigits: 2 })}`
}
