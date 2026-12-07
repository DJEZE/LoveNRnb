/**
 * What the buyer pays on top of the ticket prices.
 *
 * Stripe takes 2.9% + $0.30 of the whole charge. After that, $2.50 stays
 * with the platform for each fee unit. One fee unit is one ticket, one seat
 * in a bundle, or one of the six guests at a VIP table.
 *
 * The order is priced once, not once per ticket:
 *   total = nearest cent of (face + 2.50 * units + 0.30) / (1 - 0.029)
 *   fee   = total - face
 *
 * `face` is the ticket subtotal after any promo. A promo comes off the face
 * first, then this function grosses up whatever is left. The $0.30 is once
 * per order, and the total is rounded once per order. Two $20 tickets are
 * not two times the one-ticket total.
 *
 * Checkout, the quote route, the PaymentIntent amount, the webhook amount
 * check, the stored order, the receipt, and the public all-in price all call
 * this. Change the three numbers here.
 *
 * Rounding is half up, in integer cents. The rate is 29/1000, so the divisor
 * 971 is odd and no order lands on an exact half cent. The previous formula
 * ceiled this same per-order total, which is why a $20 ticket was $23.49.
 */
export const STRIPE_PERCENT = 0.029
export const STRIPE_FIXED_DOLLARS = 0.30
export const PLATFORM_DOLLARS_PER_TICKET = 2.50

const THOUSANDTHS = 1000

export type BuyerFeeQuote = {
  subtotalCents: number
  ticketCount: number
  feeCents: number
  totalCents: number
}

/**
 * ticketCount is the number of $2.50 fee units, not always the number of QR codes.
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
  // Nearest cent of numerator / (1 - rate). + floor(keep/2) is half up.
  const totalCents = Math.floor((numerator * THOUSANDTHS + Math.floor(keep / 2)) / keep)
  return {
    subtotalCents,
    ticketCount,
    feeCents: totalCents - subtotalCents,
    totalCents,
  }
}
