import { getPrisma, isUniqueConflict } from './db'
import { ensureTicketEmail, type EmailSender } from './email'
import { allocatePublicNumber } from './public-number'
import type { PaymentIntentSnapshot } from './stripe-events'
import { isDoorPlaceholderEmail } from '@/lib/staff/door-email'

/** Custom door amounts are charged exactly as typed: no fee or tax is added on top. */
export const CUSTOM_DOOR_NAME = 'Door Custom Ticket'
export const CUSTOM_DOOR_MIN_CENTS = 100
/** Typo guard: $2,500 typed as $250,000 must not reach a customer's card. */
export const CUSTOM_DOOR_MAX_CENTS = 500_000
export const CUSTOM_DOOR_NOTE_MAX = 60

/** Marks a PaymentIntent as a custom door sale. Only our server writes this metadata. */
export const CUSTOM_DOOR_FLAG = 'door_custom'

export type CustomDoorSale = { amountCents: number; label: string }

export function parseCustomDoorSale(value: unknown): { ok: true; value: CustomDoorSale } | { ok: false; error: string } {
  const raw = (value ?? {}) as { amountCents?: unknown; note?: unknown }
  const cents = raw.amountCents
  if (typeof cents !== 'number' || !Number.isInteger(cents)) return { ok: false, error: 'Enter an amount.' }
  if (cents < CUSTOM_DOOR_MIN_CENTS) return { ok: false, error: 'The smallest custom amount is $1.00.' }
  if (cents > CUSTOM_DOOR_MAX_CENTS) return { ok: false, error: 'The largest custom amount is $5,000.00.' }
  const note = typeof raw.note === 'string' ? raw.note.replace(/\s+/g, ' ').trim() : ''
  if (note.length > CUSTOM_DOOR_NOTE_MAX) return { ok: false, error: `Keep the note under ${CUSTOM_DOOR_NOTE_MAX} characters.` }
  return { ok: true, value: { amountCents: cents, label: note || CUSTOM_DOOR_NAME } }
}

export function isCustomDoorPayment(metadata: Record<string, string>): boolean {
  return metadata.source === 'door' && metadata[CUSTOM_DOOR_FLAG] === '1'
}

/** One per event. The "door" kind is never sold online, and it is also off and hidden. */
export function customDoorTicketTypeId(eventId: string): string {
  return `doorcustom_${eventId}`
}

/**
 * Records a paid custom door sale: one order, one line, one ticket. Repeat webhooks find the order.
 * The ticket type exists only so the order shows up in the same reports, check-in counts and refunds as
 * every other sale. Its cap grows with each sale, so it never uses up the event's real tickets.
 */
export async function fulfillCustomDoorSale(
  intent: PaymentIntentSnapshot,
  deps: { sender: EmailSender },
): Promise<{ kind: 'issued'; orderId: string }> {
  const meta = intent.metadata
  const expected = Number(meta.total_cents)
  if (intent.amount !== expected || intent.currency.toLowerCase() !== 'usd') {
    throw new Error(`Custom door payment ${intent.id} amount ${intent.amount} ${intent.currency} does not match expected ${meta.total_cents} usd`)
  }
  const prisma = getPrisma()
  const event = await prisma.event.findUnique({ where: { id: meta.event_id ?? '' }, select: { id: true, isSample: true } })
  if (!event) throw new Error(`Custom door payment ${intent.id} names event ${meta.event_id}, which does not exist`)

  const email = meta.buyer_email
  if (!email) throw new Error(`Custom door payment ${intent.id} has no buyer email`)
  const phone = meta.buyer_phone || null
  const label = meta.custom_label || CUSTOM_DOOR_NAME
  const typeId = customDoorTicketTypeId(event.id)
  const existing = () => prisma.order.findUnique({ where: { stripePaymentIntentId: intent.id }, select: { id: true } })

  let order = await existing()
  if (!order) {
    await prisma.ticketType.createMany({
      data: [{
        id: typeId,
        eventId: event.id,
        name: CUSTOM_DOOR_NAME,
        kind: 'door',
        // Not a price anyone pays. Reports split an order's money by tier price, so it can't be zero.
        priceCents: CUSTOM_DOOR_MIN_CENTS,
        inventoryCap: 1,
        admits: 1,
        maxPerOrder: 1,
        isActive: false,
        visibility: 'hidden',
        promoCodeEligible: false,
        sortOrder: 9999,
      }],
      skipDuplicates: true,
    })
    try {
      order = await prisma.$transaction(async (tx) => {
        await tx.$executeRaw`
          UPDATE ticket_types
          SET sold_count = sold_count + 1, inventory_cap = GREATEST(inventory_cap, sold_count + 1)
          WHERE id = ${typeId}`
        const created = await tx.order.create({
          data: {
            publicNumber: await allocatePublicNumber(tx, event.isSample),
            eventId: event.id,
            email,
            // The note is part of the name so it shows in the orders and check-in lists.
            name: label === CUSTOM_DOOR_NAME ? 'Door Guest' : `Door Guest (${label})`,
            phone,
            buyerFirstName: 'Door',
            buyerLastName: 'Guest',
            buyerPhone: phone,
            buyerGender: 'PREFER_NOT_TO_SAY',
            status: 'paid',
            faceCents: intent.amount,
            buyerFeeCents: 0,
            totalCents: intent.amount,
            stripePaymentIntentId: intent.id,
            paidAt: new Date(),
          },
          select: { id: true },
        })
        const item = await tx.orderItem.create({
          data: { orderId: created.id, ticketTypeId: typeId, quantity: 1, admits: 1, unitPriceCents: intent.amount, lineTotalCents: intent.amount },
        })
        await tx.ticket.create({
          data: { eventId: event.id, orderId: created.id, orderItemId: item.id, ticketTypeId: typeId, ownerEmail: email, ownerName: 'Door Guest', status: 'issued', tokenVersion: 1 },
        })
        if (!isDoorPlaceholderEmail(email)) {
          await tx.ticketEmail.create({ data: { orderId: created.id, kind: 'tickets', status: 'pending', nextAttemptAt: new Date() } })
        }
        return created
      }, { timeout: 20_000, maxWait: 10_000 })
    } catch (error) {
      if (!isUniqueConflict(error)) throw error
      order = await existing()
      if (!order) throw error
    }
  }
  if (!isDoorPlaceholderEmail(email)) await ensureTicketEmail(order.id, 'tickets', deps.sender)
  return { kind: 'issued', orderId: order.id }
}
