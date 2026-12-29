import { COUNTED_ORDER_STATUSES, orderNetFace } from '@/lib/partners/metrics'
import { getPrisma } from '@/lib/tickets/db'

export type MoneyOrder = { faceCents: number; discountCents: number; buyerFeeCents: number; taxCents: number; totalCents: number; refundedCents: number }

export type RevenueSplit = {
  /** Ticket prices after discounts and refunds. No buyer fees or tax. */
  ticketRevenueCents: number
  /** Buyer fees that were kept. */
  ticketingFeesCents: number
  taxCents: number
  refundedCents: number
  /** Everything buyers paid, less refunds. */
  grossCollectedCents: number
}

/**
 * Reporting only: adds up what is already stored on each order, and never prices anything.
 * A refund comes off tickets, tax and fees in the same proportions the buyer paid them, which is the rule the
 * venue partner reports use (orderNetFace). So a fully refunded order leaves nothing in any of them.
 */
export function splitRevenue(orders: MoneyOrder[]): RevenueSplit {
  const sum: RevenueSplit = { ticketRevenueCents: 0, ticketingFeesCents: 0, taxCents: 0, refundedCents: 0, grossCollectedCents: 0 }
  for (const o of orders) {
    const refunded = Math.min(Math.max(0, o.refundedCents), o.totalCents)
    const face = orderNetFace({ ...o, refundedCents: refunded })
    const taxRefund = o.totalCents > 0 ? Math.round((refunded * o.taxCents) / o.totalCents) : 0
    const feeRefund = Math.min(o.buyerFeeCents, Math.max(0, refunded - face.refundCents - taxRefund))
    sum.ticketRevenueCents += face.netCents
    sum.ticketingFeesCents += o.buyerFeeCents - feeRefund
    sum.taxCents += o.taxCents - taxRefund
    sum.refundedCents += o.refundedCents
    sum.grossCollectedCents += o.totalCents - o.refundedCents
  }
  return sum
}

/** The split for one event's paid orders, refunded and disputed ones included. */
export async function loadRevenueSplit(eventId: string): Promise<RevenueSplit> {
  const orders = await getPrisma().order.findMany({
    where: { eventId, status: { in: [...COUNTED_ORDER_STATUSES] } },
    select: { faceCents: true, discountCents: true, buyerFeeCents: true, taxCents: true, totalCents: true, refunds: { select: { amountCents: true } } },
  })
  return splitRevenue(orders.map(({ refunds, ...o }) => ({ ...o, refundedCents: refunds.reduce((n, r) => n + r.amountCents, 0) })))
}
