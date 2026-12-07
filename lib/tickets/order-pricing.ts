import { feeUnitsForHold } from './bundle'
import { buyerFeeQuote } from './buyer-fee'
import { promoQuote } from './promo'

export type PricedLine = {
  unitPriceCents: number
  quantity: number
  feeUnits: number
}

export type PricedOrder = {
  faceCents: number
  discountCents: number
  discountedFaceCents: number
  feeCents: number
  totalCents: number
  promoCodeId: string | null
}

type PromoShape = {
  id?: string | null
  discountType: string
  discountValue: number
}

/** A cart whose every ticket is already $0. A promo cannot discount it. */
export function cartIsFreeOnly(lines: { unitPriceCents: number }[]): boolean {
  return lines.length > 0 && lines.every((line) => line.unitPriceCents <= 0)
}

export function holdLines(
  holds: { ticketTypeId: string; quantity: number; unitPriceCents: number; admits: number }[],
  tierOf: (ticketTypeId: string) => { isTable?: boolean | null } | null | undefined,
): PricedLine[] {
  return holds.map((hold) => ({
    unitPriceCents: hold.unitPriceCents,
    quantity: hold.quantity,
    feeUnits: feeUnitsForHold(hold, tierOf(hold.ticketTypeId)),
  }))
}

/**
 * No promo: buyerFeeQuote on the full face, same numbers as before.
 * With a promo: the discount applies only to paid lines. $0 lines add fee units
 * and no face. A fully discounted face is a $0 order with no service fee.
 */
export function priceLines(lines: PricedLine[], promo: PromoShape | null): PricedOrder {
  const faceCents = lines.reduce((sum, line) => sum + line.unitPriceCents * line.quantity, 0)
  const paidFaceCents = lines.reduce((sum, line) => {
    if (line.unitPriceCents <= 0) return sum
    return sum + line.unitPriceCents * line.quantity
  }, 0)
  const feeUnits = lines.reduce((sum, line) => sum + line.feeUnits, 0)
  if (!promo || paidFaceCents <= 0) {
    const quote = buyerFeeQuote(faceCents, feeUnits)
    return {
      faceCents,
      discountCents: 0,
      discountedFaceCents: faceCents,
      feeCents: quote.feeCents,
      totalCents: quote.totalCents,
      promoCodeId: null,
    }
  }
  const priced = promoQuote({ faceCents: paidFaceCents, feeUnits, promo })
  return {
    faceCents: paidFaceCents,
    discountCents: priced.discountCents,
    discountedFaceCents: priced.discountedFaceCents,
    feeCents: priced.feeCents,
    totalCents: priced.totalCents,
    promoCodeId: promo.id ?? null,
  }
}

/** Spread a face discount across hosted Checkout line items. Fully free units are omitted. */
export function discountLineItems<T extends { unitAmountCents: number; quantity: number }>(
  lines: T[],
  discountCents: number,
): T[] {
  let left = Math.max(0, discountCents)
  const out: T[] = []
  for (const line of lines) {
    if (line.quantity < 1) continue
    if (left <= 0 || line.unitAmountCents <= 0) {
      if (line.unitAmountCents > 0) out.push(line)
      continue
    }
    let qtyLeft = line.quantity
    while (qtyLeft > 0 && left > 0) {
      const cut = Math.min(left, line.unitAmountCents)
      const unit = line.unitAmountCents - cut
      left -= cut
      if (unit > 0) out.push({ ...line, unitAmountCents: unit, quantity: 1 })
      qtyLeft -= 1
    }
    if (qtyLeft > 0) out.push({ ...line, quantity: qtyLeft })
  }
  return out
}
