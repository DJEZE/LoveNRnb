const GROUPS = [
  { id: 'ga', label: 'General Admission', kinds: ['ga', 'ga_plus', 'door'] },
  { id: 'offers', label: 'Special Offers', kinds: ['early_bird', 'add_on', 'group_bundle'] },
  { id: 'vip', label: 'VIP Tables', kinds: ['vip'] },
] as const

const GROUP_INDEX = new Map<string, number>()
GROUPS.forEach((group, index) => {
  for (const kind of group.kinds) GROUP_INDEX.set(kind, index)
})

export type TierGroup<T> = {
  id: string
  label: string
  tiers: T[]
}

export function groupTicketTiers<T extends { kind: string }>(tiers: T[]): TierGroup<T>[] {
  const buckets: T[][] = GROUPS.map(() => [])
  const other: T[] = []
  for (const tier of tiers) {
    const index = GROUP_INDEX.get(tier.kind)
    if (index === undefined) other.push(tier)
    else buckets[index].push(tier)
  }
  const grouped: TierGroup<T>[] = []
  GROUPS.forEach((group, index) => {
    if (buckets[index].length > 0) {
      grouped.push({ id: group.id, label: group.label, tiers: buckets[index] })
    }
  })
  if (other.length === 0) return grouped
  if (grouped.length === 0) return [{ id: 'tickets', label: 'Tickets', tiers: other }]
  grouped.push({ id: 'tickets', label: 'Tickets', tiers: other })
  return grouped
}
