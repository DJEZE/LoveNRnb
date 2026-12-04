/** How many separate tickets one purchase of this tier issues. */
export function ticketsInBundle(tier: { bundleSize?: number | null; admits?: number | null }): number {
  const size = tier.bundleSize ?? 1
  if (size > 1) return size
  const admits = tier.admits ?? 1
  return admits > 0 ? admits : 1
}

export function feeTicketCount(quantity: number, perPurchase: number): number {
  return quantity * Math.max(perPurchase, 1)
}

/** 1 through 20. The admin writes this into both bundle size and admits. */
export function parseBundleSize(value: unknown): number | null {
  const parsed = typeof value === 'number' ? value : Number(value)
  if (!Number.isInteger(parsed) || parsed < 1 || parsed > 20) return null
  return parsed
}
