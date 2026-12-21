import { buyerFeeQuote } from '@/lib/tickets/buyer-fee'
import { feeUnitsPerPurchase, ticketsInBundle } from '@/lib/tickets/bundle'
import type { PublicEvent, PublicTier } from '@/lib/tickets/catalog'
import { formatCents } from '@/lib/tickets/money'
import { tierSaleLabel, tierSaleState } from '@/lib/tickets/offer'
import { groupFromLabel, initialCollapsedGroups, publicSheetSections } from '@/lib/tickets/sheet-groups'

/**
 * Ticket sheet data for the iOS app. Every number comes from the same helpers the website
 * TicketSheet uses (buyerFeeQuote, tierSaleState, groupFromLabel). The app only displays it.
 */
export type MobileSheetTier = {
  id: string
  name: string
  description: string | null
  currency: string
  /** Face price of one purchase (bundle or table), cents. Used only to label order lines. */
  priceCents: number
  /** "$23.49" — same fee-inclusive number as the web row. */
  allInLabel: string
  /** "$3.49" — the fees inside allInLabel. */
  feeLabel: string
  /** Tickets in one purchase. More than 1 shows an "N pack" pill. */
  size: number
  canAdd: boolean
  minPurchases: number
  maxPurchases: number
  saleLabel: string | null
  reason: string | null
  onSale: boolean
}

export type MobileSheetSection = {
  id: string
  label: string
  count: number
  fromLabel: string | null
  tiers: MobileSheetTier[]
}

export function decorateTier(tier: PublicTier): MobileSheetTier {
  const state = tierSaleState(tier)
  const size = ticketsInBundle(tier)
  const maxPurchases = tier.onSale ? Math.min(tier.selectable, tier.maxPerOrder) : 0
  const canAdd = (state === 'available' || state === 'limited') && maxPurchases > 0
  const pack = buyerFeeQuote(tier.priceCents, feeUnitsPerPurchase(tier))
  return {
    id: tier.id,
    name: tier.name,
    // The app shows the entry-window note through the description, so it needs no app update.
    description: [tier.entryNote, tier.description].filter(Boolean).join('\n\n') || null,
    currency: tier.currency,
    priceCents: tier.priceCents,
    // A $0 ticket just says "Free" (no "$0.00 incl. $0.00 fees").
    allInLabel: pack.totalCents === 0 ? 'Free' : formatCents(pack.totalCents, tier.currency),
    feeLabel: formatCents(pack.feeCents, tier.currency),
    size,
    canAdd,
    minPurchases: tier.minPerOrder,
    maxPurchases,
    saleLabel: tierSaleLabel(state),
    reason: !tier.onSale ? tier.reason : null,
    onSale: tier.onSale,
  }
}

export function buildSections(event: Pick<PublicEvent, 'tiers' | 'groups'>): {
  sections: MobileSheetSection[]
  collapsed: Record<string, boolean>
} {
  const tiers = event.tiers.filter((tier) => tier.visibility === 'public')
  const groups = event.groups.map((group) => ({
    ...group,
    tiers: group.tiers.filter((tier) => tier.visibility === 'public'),
  }))
  const raw = publicSheetSections({ groups, tiers })
  const sections = raw.map((section) => ({
    id: section.id,
    label: section.label,
    count: section.tiers.length,
    fromLabel: groupFromLabel(section.tiers, section.tiers[0]?.currency ?? 'usd'),
    tiers: section.tiers.map(decorateTier),
  }))
  return { sections, collapsed: initialCollapsedGroups(raw) }
}
