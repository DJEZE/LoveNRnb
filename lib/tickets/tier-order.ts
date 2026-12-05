/** Cheapest price first. Equal prices keep the existing sortOrder. */
export function sortTiersCheapestFirst<T extends { priceCents?: number; sortOrder?: number }>(tiers: readonly T[]): T[] {
  return tiers.slice().sort((a, b) => {
    if (typeof a.priceCents === 'number' && typeof b.priceCents === 'number' && a.priceCents !== b.priceCents) {
      return a.priceCents - b.priceCents
    }
    return (a.sortOrder ?? 0) - (b.sortOrder ?? 0)
  })
}
