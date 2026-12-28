import crypto from 'node:crypto'
import { CARD_MIN_CHARGE_CENTS } from './buyer-fee'
import { checkoutBuyerMetadata } from './buyer'
import { reserveMultiHolds, releaseUnstampedHolds } from './checkout-multi'
import { requireEnv } from './config'
import { CUSTOM_DOOR_FLAG, parseCustomDoorSale } from './door-custom'
import { blockedEmailTldMessage } from './email-typo'
import { getPrisma } from './db'
import { holdLines, priceLines } from './order-pricing'
import { getTicketStripe } from './payments'
import { publicVisible } from './visibility'
import { doorPlaceholderEmail } from '@/lib/staff/door-email'

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

export type DoorPaymentResult =
  | { ok: true; value: { clientSecret: string; paymentIntentId: string; amountCents: number; faceCents: number; feeCents: number } }
  | { ok: false; status: number; error: string }

/**
 * A walk-up sale. Same holds, same priceLines/buyerFeeQuote, same PaymentIntent metadata as the online
 * embedded checkout (hold_ids, event_id, face/fee/total cents). Only differences: payment method is
 * card_present (Tap to Pay), and metadata says source=door plus which staff member sold it.
 * The order and tickets are created later by the existing Stripe webhook, never here.
 */
export async function createDoorPaymentIntent(input: {
  eventId: string
  items: { ticketTypeId: string; quantity: number }[]
  email: string | null
  phone: string | null
  idempotencyKey: string
  staffId: string
  staffEmail: string
}): Promise<DoorPaymentResult> {
  requireEnv('STRIPE_SECRET_KEY')
  const email = (input.email ?? '').trim().toLowerCase()
  if (email && (!EMAIL.test(email) || email.length > 200)) {
    return { ok: false, status: 400, error: 'Enter a valid email address, or leave it blank.' }
  }
  const phone = (input.phone ?? '').trim()
  if (phone.length > 40) return { ok: false, status: 400, error: 'Phone number is too long.' }

  const buyerEmail = email || doorPlaceholderEmail(input.idempotencyKey)
  const reserved = await reserveMultiHolds({
    items: input.items,
    name: 'Door Guest',
    email: buyerEmail,
    phone: phone || null,
    firstName: 'Door',
    lastName: 'Guest',
    gender: 'PREFER_NOT_TO_SAY',
    idempotencyKey: input.idempotencyKey,
    rateSubject: `door:${input.staffId}`,
  })
  if (!reserved.ok) return { ok: false, status: reserved.status, error: reserved.error }

  const holds = reserved.holds
  const holdIds = holds.map((h) => h.id)
  const tiers = await getPrisma().ticketType.findMany({
    where: { id: { in: holds.map((h) => h.ticketTypeId) } },
    include: { event: true },
  })
  const fail = async (status: number, error: string): Promise<DoorPaymentResult> => {
    await releaseUnstampedHolds(holdIds)
    return { ok: false, status, error }
  }
  if (tiers.length === 0) return fail(404, 'Ticket not found')
  if (tiers.some((t) => t.eventId !== input.eventId)) return fail(409, 'Choose tickets from the selected event.')
  if (tiers.some((t) => !t.isActive || !publicVisible(t.kind))) return fail(404, 'Ticket not found')
  if (tiers.some((t) => t.currency.toLowerCase() !== 'usd')) return fail(409, 'This event cannot be paid at the door.')
  const event = tiers[0].event
  if (event.status !== 'published') return fail(409, 'This event is not on sale.')

  const tierById = new Map(tiers.map((t) => [t.id, t]))
  const charge = priceLines(holdLines(holds, (id) => tierById.get(id)), null)
  if (charge.totalCents < CARD_MIN_CHARGE_CENTS) return fail(409, 'This order is below the minimum card charge.')

  const metadata: Record<string, string> = {
    hold_ids: holdIds.join(','),
    event_id: event.id,
    face_cents: String(charge.faceCents),
    fee_cents: String(charge.feeCents),
    total_cents: String(charge.totalCents),
    channel: 'door',
    source: 'door',
    staff_id: input.staffId,
    staff_email: input.staffEmail,
    items: input.items.map((i) => `${i.ticketTypeId}x${i.quantity}`).join(',').slice(0, 480),
    ...checkoutBuyerMetadata({ name: 'Door Guest', firstName: 'Door', lastName: 'Guest', email: buyerEmail, phone: phone || null, gender: 'PREFER_NOT_TO_SAY' }),
  }

  try {
    const stripe = getTicketStripe()
    const intent = await stripe.paymentIntents.create({
      amount: charge.totalCents,
      currency: 'usd',
      allowed_payment_method_types: ['card_present'],
      capture_method: 'automatic',
      description: `${event.name} tickets (door)`.slice(0, 1000),
      metadata,
      ...(email ? { receipt_email: email } : {}),
    }, {
      idempotencyKey: `door_pi_${crypto.createHash('sha256').update(holdIds.join(',')).digest('hex').slice(0, 40)}`,
    })
    if (!intent.client_secret) throw new Error('PaymentIntent had no client secret')
    if (intent.amount !== charge.totalCents) throw new Error('PaymentIntent amount did not match quote')
    await getPrisma().inventoryHold.updateMany({ where: { id: { in: holdIds } }, data: { stripePaymentIntentId: intent.id } })
    return {
      ok: true,
      value: {
        clientSecret: intent.client_secret,
        paymentIntentId: intent.id,
        amountCents: intent.amount,
        faceCents: charge.faceCents,
        feeCents: charge.feeCents,
      },
    }
  } catch (error) {
    await releaseUnstampedHolds(holdIds)
    console.error(JSON.stringify({ level: 'error', msg: 'door_payment_intent_failed', error: error instanceof Error ? error.message.slice(0, 300) : 'unknown' }))
    return { ok: false, status: 502, error: 'Stripe could not start the payment. No charge was made.' }
  }
}

/**
 * A custom amount typed in by staff. Charged exactly as entered, with no fee or tax added, and no ticket
 * inventory is held. The same Stripe webhook records it (see door-custom.ts).
 */
export async function createCustomDoorPaymentIntent(input: {
  eventId: string
  custom: unknown
  email: string | null
  phone: string | null
  idempotencyKey: string
  staffId: string
  staffEmail: string
}): Promise<DoorPaymentResult> {
  requireEnv('STRIPE_SECRET_KEY')
  const sale = parseCustomDoorSale(input.custom)
  if (!sale.ok) return { ok: false, status: 400, error: sale.error }
  const { amountCents, label } = sale.value
  if (!/^[A-Za-z0-9_-]{8,200}$/.test(input.idempotencyKey)) return { ok: false, status: 400, error: 'Start the sale again.' }
  const email = (input.email ?? '').trim().toLowerCase()
  if (email && (!EMAIL.test(email) || email.length > 200)) {
    return { ok: false, status: 400, error: 'Enter a valid email address, or leave it blank.' }
  }
  const blocked = email ? blockedEmailTldMessage(email) : null
  if (blocked) return { ok: false, status: 400, error: blocked }
  const phone = (input.phone ?? '').trim()
  if (phone.length > 40) return { ok: false, status: 400, error: 'Phone number is too long.' }
  const event = await getPrisma().event.findUnique({ where: { id: input.eventId }, select: { id: true, name: true, status: true } })
  if (!event) return { ok: false, status: 404, error: 'Event not found' }
  if (event.status !== 'published') return { ok: false, status: 409, error: 'This event is not on sale.' }

  const buyerEmail = email || doorPlaceholderEmail(input.idempotencyKey)
  const metadata: Record<string, string> = {
    [CUSTOM_DOOR_FLAG]: '1',
    custom_label: label,
    event_id: event.id,
    face_cents: String(amountCents),
    fee_cents: '0',
    total_cents: String(amountCents),
    channel: 'door',
    source: 'door',
    staff_id: input.staffId,
    staff_email: input.staffEmail,
    ...checkoutBuyerMetadata({ name: 'Door Guest', firstName: 'Door', lastName: 'Guest', email: buyerEmail, phone: phone || null, gender: 'PREFER_NOT_TO_SAY' }),
  }
  try {
    // Same key with the same details returns the same payment, so a double tap can't charge twice.
    const key = crypto.createHash('sha256').update(JSON.stringify([input.idempotencyKey, metadata])).digest('hex').slice(0, 40)
    const intent = await getTicketStripe().paymentIntents.create({
      amount: amountCents,
      currency: 'usd',
      allowed_payment_method_types: ['card_present'],
      capture_method: 'automatic',
      description: `${event.name}: ${label} (door)`.slice(0, 1000),
      metadata,
      ...(email ? { receipt_email: email } : {}),
    }, { idempotencyKey: `door_custom_${key}` })
    if (!intent.client_secret) throw new Error('PaymentIntent had no client secret')
    if (intent.amount !== amountCents) throw new Error('PaymentIntent amount did not match')
    return { ok: true, value: { clientSecret: intent.client_secret, paymentIntentId: intent.id, amountCents, faceCents: amountCents, feeCents: 0 } }
  } catch (error) {
    console.error(JSON.stringify({ level: 'error', msg: 'door_custom_intent_failed', error: error instanceof Error ? error.message.slice(0, 300) : 'unknown' }))
    return { ok: false, status: 502, error: 'Stripe could not start the payment. No charge was made.' }
  }
}

/** Terminal connection token plus the Stripe Terminal location the reader belongs to. */
export async function terminalConnectionToken(): Promise<{ secret: string; locationId: string }> {
  const stripe = getTicketStripe()
  let locationId = process.env.STRIPE_TERMINAL_LOCATION_ID?.trim() ?? ''
  if (!locationId) {
    const list = await stripe.terminal.locations.list({ limit: 1 })
    locationId = list.data[0]?.id ?? ''
  }
  if (!locationId) throw new Error('No Stripe Terminal location. Create one in the Stripe dashboard or set STRIPE_TERMINAL_LOCATION_ID.')
  const token = await stripe.terminal.connectionTokens.create({ location: locationId })
  return { secret: token.secret, locationId }
}
