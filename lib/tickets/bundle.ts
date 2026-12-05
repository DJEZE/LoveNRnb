/** How many separate tickets one purchase of this tier issues. */
export function ticketsInBundle(tier: { bundleSize?: number | null; admits?: number | null }): number {
  const size = tier.bundleSize ?? 1
  if (size > 1) return size
  const admits = tier.admits ?? 1
  return admits > 0 ? admits : 1
}

/**
 * Stepper values are tickets. Quote and checkout `quantity` is whole bundles.
 * A count that is not a multiple of the pack is not a valid order.
 */
export function ticketsToBundleQuantity(tickets: number, perBundle: number): number | null {
  const size = Math.max(perBundle, 1)
  if (!Number.isInteger(tickets) || tickets < 0 || tickets % size !== 0) return null
  return tickets / size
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
