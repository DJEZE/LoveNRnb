import type { Tx } from './db'

export async function lockTicketType(tx: Tx, ticketTypeId: string): Promise<void> {
  const rows = await tx.$queryRaw<{ id: string }[]>`
    SELECT id FROM ticket_types WHERE id = ${ticketTypeId} FOR UPDATE
  `
  if (rows.length === 0) {
    throw new Error(`Ticket type ${ticketTypeId} does not exist`)
  }
}

/**
 * Frees a hold only after Stripe has said the Checkout session expired AND the
 * grace period has passed. A clock alone never does this. Checkout and payment
 * call it while they already hold the tier lock, so a late payment and a late
 * expiry cannot both take the last seat.
 */
/**
 * Embedded PaymentIntents have no Checkout session to send `checkout.session.expired`.
 * After the same grace window, the next buyer under this tier lock frees those holds.
 * A hold still inside the window stays active so a late wallet confirmation can finish.
 * Hosted Checkout holds are left to the Stripe expiry signal.
 */
export async function releaseExpiredEmbeddedHolds(tx: Tx, ticketTypeId: string, now = new Date()): Promise<number> {
  const result = await tx.inventoryHold.updateMany({
    where: {
      ticketTypeId,
      status: 'active',
      stripeCheckoutSessionId: null,
      stripePaymentIntentId: { not: null },
      graceUntil: { lte: now },
    },
    data: { status: 'expired' },
  })
  return result.count
}

export async function releaseSignaledHolds(tx: Tx, ticketTypeId: string, now = new Date()): Promise<number> {
  const result = await tx.inventoryHold.updateMany({
    where: {
      ticketTypeId,
      status: 'active',
      expiryReceivedAt: { not: null },
      graceUntil: { lte: now },
    },
    data: { status: 'expired' },
  })
  return result.count
}

export async function heldAdmissions(tx: Tx, ticketTypeId: string, exceptHoldId?: string): Promise<number> {
  const totals = await tx.inventoryHold.aggregate({
    where: {
      ticketTypeId,
      status: 'active',
      ...(exceptHoldId ? { id: { not: exceptHoldId } } : {}),
    },
    _sum: { admissions: true },
  })
  return totals._sum.admissions ?? 0
}

export async function returnAdmissions(tx: Tx, ticketTypeId: string, admissions: number): Promise<void> {
  if (admissions <= 0) return
  await lockTicketType(tx, ticketTypeId)
  await tx.$executeRaw`
    UPDATE ticket_types
    SET sold_count = GREATEST(0, sold_count - ${admissions})
    WHERE id = ${ticketTypeId}
  `
}
