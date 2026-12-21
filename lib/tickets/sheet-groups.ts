import { formatCents } from './money'
import { publicFromCents, type FromPriceTier } from './offer'
import { sortTiersCheapestFirst } from './tier-order'

export function publicSheetSections<T extends { id: string; priceCents?: number; sortOrder?: number }>(input: {
  groups: { id: string; name: string; tiers: T[] }[]
  tiers: T[]
}): { id: string; label: string; tiers: T[] }[] {
  const sections = input.groups
    .filter((group) => group.tiers.length > 0)
    .map((group) => ({
      id: group.id,
      label: group.name,
      tiers: sortTiersCheapestFirst(group.tiers),
    }))
  const placed = new Set(sections.flatMap((section) => section.tiers.map((tier) => tier.id)))
  const loose = sortTiersCheapestFirst(input.tiers.filter((tier) => !placed.has(tier.id)))
  // Tickets that are not in a group come first and stand on their own, above the group bars.
  if (loose.length > 0) sections.unshift({ id: 'tickets', label: 'Tickets', tiers: loose })
  return sections
}

/** Every group starts closed, including General Admission. True means collapsed. */
export function initialCollapsedGroups(sections: { id: string }[]): Record<string, boolean> {
  const collapsed: Record<string, boolean> = {}
  for (const section of sections) collapsed[section.id] = true
  return collapsed
}

/** Cheapest per-person all-in in this group, same rule as the buy pill. */
export function groupFromLabel(tiers: readonly FromPriceTier[], currency = 'usd'): string | null {
  const cents = publicFromCents(tiers)
  if (cents === null) return null
  if (cents === 0) return 'Free'
  return `from ${formatCents(cents, currency)}`
}
