import crypto from 'node:crypto'
import { clerkUserMetadata } from '@/lib/accounts/clerk-id'
import { metaMatchMetadata } from '../meta/events'
import { utmMetadata, type Utm } from '@/lib/attribution/utm'
import { checkoutBuyerMetadata, parsePublicCheckout } from './buyer'
import { CARD_MIN_CHARGE_CENTS } from './buyer-fee'
import { MULTI_CHECKOUT_RATE_ROUTE, releaseUnstampedHolds, reserveMultiHolds } from './checkout-multi'
import { assertTestStripeKey, requireEnv } from './config'
import { getPrisma } from './db'
import { cartIsFreeOnly, holdLines, priceLines } from './order-pricing'
import { stripePayments, type TicketPayments } from './payments'
import { FREE_TICKET_PROMO_ERROR } from './promo'
import { loadRedeemablePromo } from './promo-lookup'
import { consumeRateLimit } from './rate-limit'

/**
 * On-page Apple Pay, Google Pay, Link, and card all pay one PaymentIntent.
 * The draft is the order before Stripe confirms it.
 *
 * EmbeddedPaymentDraft
 *   items: { ticketTypeId, quantity }[]   // same shape as hosted multi checkout
 *   firstName, lastName, email, phone     // wallet sheet or our buyer form
 *   gender: FEMALE | MALE | PREFER_NOT_TO_SAY
 *   idempotencyKey                        // retries reuse the same holds and PaymentIntent
 *   rateSubject                           // client IP, same limiter as hosted checkout
 *
 * PaymentIntent.amount is buyerFeeQuote(face, ticketCount).totalCents.
 * A promo discounts the face first; the fee is recomputed on what is left.
 * Metadata is the order draft: hold_ids, event_id, face_cents, fee_cents,
 * total_cents, channel=embedded, promo_code_id, discount_cents,
 * and buyer_first_name / buyer_last_name / buyer_phone.
 *
 * EmbeddedPaymentResult
 *   ok: { clientSecret, paymentIntentId, amountCents, currency }
 *   not ok: { status, error, retryAt?, remaining? }
 */
export type EmbeddedPaymentDraft = {
  items: { ticketTypeId: string; quantity: number }[]
  firstName?: string | null
  lastName?: string | null
  email?: string | null
  phone?: string | null
  gender?: string | null
  promoCodeId?: string | null
  idempotencyKey: string
  rateSubject: string
  clerkUserId?: string | null
  stripeCustomerId?: string | null
  savePaymentMethod?: boolean
  /** UTM values from the first-party cookie. Copied to PaymentIntent metadata, then to the order. */
  utm?: Utm
  /** Facebook click cookies plus the request IP and user agent. Stored on the PaymentIntent for CAPI. */
  attribution?: {
    fbp?: string | null
    fbc?: string | null
    clientIp?: string | null
    clientUserAgent?: string | null
  }
}

export type EmbeddedPaymentResult =
  | {
      ok: true
      clientSecret: string
      paymentIntentId: string
      amountCents: number
      currency: string
    }
  | { ok: false; status: number; error: string; retryAt?: Date; remaining?: number }

const REUSABLE_INTENT = new Set([
  'requires_payment_method',
  'requires_confirmation',
  'requires_action',
  'processing',
])

export async function createEmbeddedPayment(
  input: EmbeddedPaymentDraft,
  deps?: { payments?: TicketPayments; now?: Date },
): Promise<EmbeddedPaymentResult> {
  assertTestStripeKey(requireEnv('STRIPE_SECRET_KEY'))
  const now = deps?.now ?? new Date()
  const rate = await consumeRateLimit({
    route: MULTI_CHECKOUT_RATE_ROUTE,
    subject: input.rateSubject,
    now,
  })
  if (!rate.allowed) {
    return { ok: false, status: 429, error: 'Too many checkout attempts. Wait a few minutes and try again.', retryAt: rate.retryAt }
  }

  const buyer = parsePublicCheckout(input)
  if (!buyer.ok) return { ok: false, status: 400, error: buyer.error }

  const reserved = await reserveMultiHolds({
    items: input.items,
    name: buyer.buyer.name,
    email: buyer.buyer.email,
    phone: buyer.buyer.phone,
    firstName: buyer.buyer.firstName,
    lastName: buyer.buyer.lastName,
    gender: buyer.buyer.gender,
    idempotencyKey: input.idempotencyKey,
    rateSubject: input.rateSubject,
  }, now)
  if (!reserved.ok) return reserved

  const holds = reserved.holds
  if (holds.some((hold) => hold.stripeCheckoutSessionId)) {
    return { ok: false, status: 409, error: 'This checkout was already used for a different order. Reload and try again.' }
  }

  const prisma = getPrisma()
  const tiers = await prisma.ticketType.findMany({
    where: { id: { in: holds.map((hold) => hold.ticketTypeId) } },
    include: { event: true },
  })
  if (tiers.length === 0) return { ok: false, status: 404, error: 'Ticket not found' }
  const currencies = new Set(tiers.map((tier) => tier.currency.toLowerCase()))
  if (currencies.size !== 1 || !currencies.has('usd')) {
    return { ok: false, status: 409, error: 'This event cannot be paid on this page.' }
  }
  if (new Set(tiers.map((tier) => tier.eventId)).size !== 1) {
    return { ok: false, status: 409, error: 'Choose tickets from one event.' }
  }

  const event = tiers[0].event
  const tierById = new Map(tiers.map((tier) => [tier.id, tier]))
  const lines = holdLines(holds, (id) => tierById.get(id))
  const holdIds = holds.map((hold) => hold.id)
  const requestedPromo = input.promoCodeId?.trim() ?? ''
  if (requestedPromo && cartIsFreeOnly(lines)) {
    await releaseUnstampedHolds(holdIds)
    return { ok: false, status: 409, error: FREE_TICKET_PROMO_ERROR }
  }
  const promo = await loadRedeemablePromo(requestedPromo, event.id, now)
  if (!promo.ok) {
    await releaseUnstampedHolds(holdIds)
    return { ok: false, status: promo.status, error: promo.error }
  }
  const charge = priceLines(lines, promo.promo)
  if (charge.totalCents === 0 && charge.promoCodeId) {
    await releaseUnstampedHolds(holdIds)
    return { ok: false, status: 409, error: 'This order is free. Confirm it without a card.' }
  }
  if (charge.totalCents < CARD_MIN_CHARGE_CENTS) {
    await releaseUnstampedHolds(holdIds)
    return { ok: false, status: 409, error: 'This order is below the minimum card charge.' }
  }

  const metadata: Record<string, string> = {
    hold_ids: holdIds.join(','),
    event_id: event.id,
    face_cents: String(charge.faceCents),
    fee_cents: String(charge.feeCents),
    total_cents: String(charge.totalCents),
    channel: 'embedded',
    ...checkoutBuyerMetadata(buyer.buyer),
    ...clerkUserMetadata(input.clerkUserId),
    ...utmMetadata(input.utm),
    ...(charge.promoCodeId ? { promo_code_id: charge.promoCodeId, discount_cents: String(charge.discountCents) } : {}),
    ...metaMatchMetadata({
      fbp: input.attribution?.fbp,
      fbc: input.attribution?.fbc,
      clientIp: input.attribution?.clientIp,
      clientUserAgent: input.attribution?.clientUserAgent,
    }),
  }

  const payments = deps?.payments ?? stripePayments()
  const intentIds = Array.from(new Set(holds.map((hold) => hold.stripePaymentIntentId).filter((id): id is string => Boolean(id))))
  if (intentIds.length > 1) {
    return { ok: false, status: 409, error: 'This checkout was already used for a different order. Reload and try again.' }
  }
  if (intentIds.length === 1) {
    const existing = await payments.retrievePaymentIntent(intentIds[0])
    if (!existing) return { ok: false, status: 502, error: 'Stripe could not reopen this payment. No charge was made.' }
    if (!REUSABLE_INTENT.has(existing.status)) {
      return { ok: false, status: 409, error: 'This checkout expired. Reload the page and try again.' }
    }
    const sameAmount = existing.amount === charge.totalCents && existing.currency.toLowerCase() === 'usd'
    const samePromo = (existing.metadata?.promo_code_id?.trim() ?? '') === (charge.promoCodeId ?? '')
      && (existing.metadata?.discount_cents ?? '0') === String(charge.discountCents)
    if (!sameAmount || !samePromo) {
      if (!payments.updatePaymentIntent) {
        return { ok: false, status: 409, error: 'The price changed. Reload the page and try again.' }
      }
      const nextMetadata: Record<string, string> = {
        ...metadata,
        promo_code_id: charge.promoCodeId ?? '',
        discount_cents: String(charge.discountCents),
      }
      try {
        await payments.updatePaymentIntent({
          id: existing.id,
          amountCents: charge.totalCents,
          metadata: nextMetadata,
          stripeCustomerId: input.stripeCustomerId,
          savePaymentMethod: input.savePaymentMethod,
        })
      } catch (error) {
        console.error(JSON.stringify({
          level: 'error',
          msg: 'payment_intent_promo_update_failed',
          error: error instanceof Error ? error.message : 'Could not update the payment',
        }))
        return { ok: false, status: 409, error: 'The price changed. Reload the page and try again.' }
      }
      return {
        ok: true,
        clientSecret: existing.clientSecret,
        paymentIntentId: existing.id,
        amountCents: charge.totalCents,
        currency: 'usd',
      }
    }
    if (input.stripeCustomerId && payments.updatePaymentIntent) {
      try {
        await payments.updatePaymentIntent({
          id: existing.id,
          stripeCustomerId: input.stripeCustomerId,
          savePaymentMethod: input.savePaymentMethod,
        })
      } catch (error) {
        console.error(JSON.stringify({
          level: 'error',
          msg: 'payment_intent_customer_update_failed',
          error: error instanceof Error ? error.message : 'Could not attach the saved customer',
        }))
      }
    }
    return {
      ok: true,
      clientSecret: existing.clientSecret,
      paymentIntentId: existing.id,
      amountCents: existing.amount,
      currency: existing.currency,
    }
  }

  try {
    const intent = await payments.createPaymentIntent({
      holdIds,
      idempotencyKey: embeddedIdempotencyKey(holdIds),
      amountCents: charge.totalCents,
      currency: 'usd',
      customerEmail: buyer.buyer.email,
      description: `${event.name} tickets`,
      metadata,
      stripeCustomerId: input.stripeCustomerId,
      savePaymentMethod: input.savePaymentMethod,
    })
    if (intent.amount !== charge.totalCents || intent.currency.toLowerCase() !== 'usd') {
      throw new Error(`PaymentIntent amount ${intent.amount} ${intent.currency} did not match quote ${charge.totalCents} usd`)
    }
    await prisma.inventoryHold.updateMany({
      where: { id: { in: holdIds } },
      data: { stripePaymentIntentId: intent.id },
    })
    return {
      ok: true,
      clientSecret: intent.clientSecret,
      paymentIntentId: intent.id,
      amountCents: intent.amount,
      currency: intent.currency,
    }
  } catch (error) {
    await releaseUnstampedHolds(holdIds)
    const message = error instanceof Error ? error.message : 'Checkout failed'
    console.error(JSON.stringify({
      level: 'error',
      msg: 'ticket_embedded_payment_intent_failed',
      holdIds: holdIds.join(','),
      error: message.slice(0, 300),
    }))
    return { ok: false, status: 502, error: 'Stripe could not start payment. No charge was made.' }
  }
}

function embeddedIdempotencyKey(holdIds: string[]): string {
  const digest = crypto.createHash('sha256').update(holdIds.slice().sort().join(',')).digest('hex').slice(0, 48)
  return `emb_${digest}`
}
