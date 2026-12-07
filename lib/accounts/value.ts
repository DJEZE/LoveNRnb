export const LOYAL_CENTS = 10_000
export const INSIDER_CENTS = 50_000

export type LoyaltyTier = 'new' | 'regular' | 'loyal' | 'insider'

export function loyaltyTier(lifetimeValueCents: number, paidOrderCount: number): LoyaltyTier {
  if (lifetimeValueCents >= INSIDER_CENTS) return 'insider'
  if (lifetimeValueCents >= LOYAL_CENTS) return 'loyal'
  if (paidOrderCount >= 1) return 'regular'
  return 'new'
}

export function lifetimeValueCents(orders: { status: string; totalCents: number; refundedCents: number }[]): number {
  return orders.reduce((sum, order) => {
    if (order.status !== 'paid') return sum
    return sum + Math.max(0, order.totalCents - Math.max(0, order.refundedCents))
  }, 0)
}
