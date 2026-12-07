/** Guests a table counts toward the buyer fee. One table still issues one QR code. */
export const TABLE_GUESTS = 6

type TierSize = {
  bundleSize?: number | null
  admits?: number | null
  isTable?: boolean | null
}

export function isTableTier(tier: { isTable?: boolean | null }): boolean {
  return tier.isTable === true
}

/** How many separate tickets one purchase of this tier issues. */
export function ticketsInBundle(tier: TierSize): number {
  const size = tier.bundleSize ?? 1
  if (size > 1) return size
  const admits = tier.admits ?? 1
  return admits > 0 ? admits : 1
}

/** QR codes one purchase issues. A table is one code for the whole table. */
export function ticketsIssuedPerPurchase(tier: TierSize): number {
  if (isTableTier(tier)) return 1
  return ticketsInBundle(tier)
}

/**
 * $2.50 fee units for one purchase.
 * Bundles use tickets issued. A table uses TABLE_GUESTS and still issues one ticket.
 */
export function feeUnitsPerPurchase(tier: TierSize): number {
  if (isTableTier(tier)) return TABLE_GUESTS
  return ticketsInBundle(tier)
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

/** Fee units for a hold. Non-tables keep the admits snapshot. Tables count TABLE_GUESTS each. */
export function feeUnitsForHold(
  hold: { quantity: number; admits: number },
  tier: { isTable?: boolean | null } | null | undefined,
): number {
  const perPurchase = tier && isTableTier(tier) ? TABLE_GUESTS : Math.max(hold.admits, 1)
  return hold.quantity * perPurchase
}

export function feeUnitsForSelection(items: readonly (TierSize & { quantity: number })[]): number {
  return items.reduce((sum, item) => sum + feeTicketCount(item.quantity, feeUnitsPerPurchase(item)), 0)
}

/** 1 through 20. The admin writes this into both bundle size and admits. */
export function parseBundleSize(value: unknown): number | null {
  const parsed = typeof value === 'number' ? value : Number(value)
  if (!Number.isInteger(parsed) || parsed < 1 || parsed > 20) return null
  return parsed
}
