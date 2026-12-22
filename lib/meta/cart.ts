import { buyerFeeQuote } from '@/lib/tickets/buyer-fee'
import { feeUnitsPerPurchase, ticketsInBundle, ticketsToBundleQuantity } from '@/lib/tickets/bundle'
import { purchaseAdmissions } from './admissions'

type CartTier = { priceCents: number; bundleSize?: number | null; admits?: number | null; isTable?: boolean | null }

/**
 * AddToCart value and num_items for what was just picked on the ticket sheet. The stepper counts tickets,
 * but a price is per purchase (a $30 2-pack is one purchase of 2 tickets), so this converts to purchases
 * first. Value is the all-in amount (with fees), the same basis as InitiateCheckout and Purchase.
 */
export function addToCartFigures(tier: CartTier, ticketsPicked: number): { valueCents: number; admissions: number } {
  const purchases = ticketsToBundleQuantity(ticketsPicked, ticketsInBundle(tier)) ?? 0
  if (purchases < 1) return { valueCents: 0, admissions: 0 }
  const quote = buyerFeeQuote(tier.priceCents * purchases, feeUnitsPerPurchase(tier) * purchases)
  return { valueCents: quote.totalCents, admissions: purchaseAdmissions([{ quantity: purchases, ...tier }]) }
}
