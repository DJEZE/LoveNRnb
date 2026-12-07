/**
 * What the buyer pays on top of the ticket prices.
 * Stripe takes 2.9% + $0.30 of the whole charge. The rest of the fee is $2.00 per ticket.
 * Change these three numbers here. Checkout, the quote, and the stored order all read them.
 */
export const STRIPE_PERCENT = 0.029
export const STRIPE_FIXED_DOLLARS = 0.30
export const PLATFORM_DOLLARS_PER_TICKET = 2.50
/** Stripe will not create a card PaymentIntent below this. A $0 total is a free order, not a card charge. */
export const CARD_MIN_CHARGE_CENTS = 50

const THOUSANDTHS = 1000

export type BuyerFeeQuote = {
  subtotalCents: number
  ticketCount: number
  feeCents: number
  totalCents: number
}

/**
 * ticketCount is the number of $2 fee units, not always the number of QR codes.
 * Pass tickets issued for a normal tier or a bundle. Pass 6 per table.
 */
export function buyerFeeQuote(subtotalCents: number, ticketCount: number): BuyerFeeQuote {
  if (!Number.isInteger(subtotalCents) || subtotalCents < 0) {
    throw new Error('subtotalCents must be a non-negative integer')
  }
  if (!Number.isInteger(ticketCount) || ticketCount < 0) {
    throw new Error('ticketCount must be a non-negative integer')
  }
  if (subtotalCents === 0) {
    return { subtotalCents: 0, ticketCount, feeCents: 0, totalCents: 0 }
  }
  if (ticketCount < 1) {
    throw new Error('a paid order needs at least one ticket')
  }

  const rateThousandths = Math.round(STRIPE_PERCENT * THOUSANDTHS)
  const keep = THOUSANDTHS - rateThousandths
  if (rateThousandths <= 0 || keep <= 0) {
    throw new Error('STRIPE_PERCENT must be between 0 and 1')
  }
  const fixedCents = Math.round(STRIPE_FIXED_DOLLARS * 100)
  const perTicketCents = Math.round(PLATFORM_DOLLARS_PER_TICKET * 100)
  const numerator = subtotalCents + fixedCents + perTicketCents * ticketCount
  // ceil(numerator / (1 - rate)) with the rate in thousandths, in integer cents.
  const totalCents = Math.floor((numerator * THOUSANDTHS + keep - 1) / keep)
  return {
    subtotalCents,
    ticketCount,
    feeCents: totalCents - subtotalCents,
    totalCents,
  }
}
