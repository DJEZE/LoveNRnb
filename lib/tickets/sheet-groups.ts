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
  if (loose.length > 0) sections.push({ id: 'tickets', label: 'Tickets', tiers: loose })
  return sections
}
