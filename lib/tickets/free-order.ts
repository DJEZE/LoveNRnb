import { clerkUserMetadata } from '@/lib/accounts/clerk-id'
import { metaMatchMetadata } from '@/lib/meta/events'
import { checkoutBuyerMetadata, parsePublicCheckout } from './buyer'
import { MULTI_CHECKOUT_RATE_ROUTE, releaseUnstampedHolds, reserveMultiHolds } from './checkout-multi'
import { assertTestStripeKey, requireEnv } from './config'
import { getPrisma } from './db'
import { brevoSender, type EmailSender } from './email'
import { fulfillFreeHolds, freePaymentIntentId } from './fulfill'
import { cartIsFreeOnly, holdLines, priceLines } from './order-pricing'
import { stripePayments, type TicketPayments } from './payments'
import { FREE_TICKET_PROMO_ERROR } from './promo'
import { loadRedeemablePromo } from './promo-lookup'
import { consumeRateLimit } from './rate-limit'

export type FreeOrderDraft = {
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
  /** Facebook click cookies plus IP and user agent, stored for the Meta server event. */
  attribution?: { fbp?: string | null; fbc?: string | null; clientIp?: string | null; clientUserAgent?: string | null }
}

export type FreeOrderResult =
  | { ok: true; orderId: string; paymentIntentId: string; amountCents: number }
  | { ok: false; status: number; error: string; retryAt?: Date }

export async function completeFreePromoOrder(
  input: FreeOrderDraft,
  deps?: { payments?: TicketPayments; sender?: EmailSender; now?: Date },
): Promise<FreeOrderResult> {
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

  const replay = await replayFreeOrder(input.idempotencyKey, input.items)
  if (replay) return { ok: true, ...replay }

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
  const holdIds = holds.map((hold) => hold.id)
  if (holds.some((hold) => hold.stripeCheckoutSessionId || hold.stripePaymentIntentId)) {
    return { ok: false, status: 409, error: 'This checkout was already used for a different order. Reload and try again.' }
  }

  const prisma = getPrisma()
  const tiers = await prisma.ticketType.findMany({
    where: { id: { in: holds.map((hold) => hold.ticketTypeId) } },
    include: { event: true },
  })
  if (tiers.length === 0) return { ok: false, status: 404, error: 'Ticket not found' }
  if (new Set(tiers.map((tier) => tier.eventId)).size !== 1) {
    await releaseUnstampedHolds(holdIds)
    return { ok: false, status: 409, error: 'Choose tickets from one event.' }
  }
  const event = tiers[0].event
  const tierById = new Map(tiers.map((tier) => [tier.id, tier]))
  const lines = holdLines(holds, (id) => tierById.get(id))
  // A cart where every ticket is already $0 (like "Ladies free") needs no promo code. Any other cart reaches
  // $0 only through a promo code, and a promo code never applies to a cart that is already free.
  const freeOnly = cartIsFreeOnly(lines)
  const promoCodeId = input.promoCodeId?.trim() ?? ''
  if (freeOnly && promoCodeId) {
    await releaseUnstampedHolds(holdIds)
    return { ok: false, status: 409, error: FREE_TICKET_PROMO_ERROR }
  }
  if (!freeOnly && !promoCodeId) {
    await releaseUnstampedHolds(holdIds)
    return { ok: false, status: 400, error: 'Enter a promo code.' }
  }

  let charge: ReturnType<typeof priceLines>
  if (freeOnly) {
    charge = priceLines(lines, null)
    if (charge.totalCents !== 0) {
      await releaseUnstampedHolds(holdIds)
      return { ok: false, status: 409, error: 'This order still has a balance. Pay the total to get your tickets.' }
    }
  } else {
    const promo = await loadRedeemablePromo(promoCodeId, event.id, now)
    if (!promo.ok) {
      await releaseUnstampedHolds(holdIds)
      return { ok: false, status: promo.status, error: promo.error }
    }
    charge = priceLines(lines, promo.promo)
    if (charge.totalCents !== 0 || !charge.promoCodeId) {
      await releaseUnstampedHolds(holdIds)
      return { ok: false, status: 409, error: 'This order still has a balance. Pay the total to get your tickets.' }
    }
  }

  const result = await fulfillFreeHolds({
    holds,
    eventId: event.id,
    charge,
    metadata: {
      ...checkoutBuyerMetadata(buyer.buyer),
      ...clerkUserMetadata(input.clerkUserId),
      ...metaMatchMetadata(input.attribution ?? {}),
    },
  }, {
    payments: deps?.payments ?? stripePayments(),
    sender: deps?.sender ?? brevoSender,
  })
  if (!result.ok) {
    await releaseUnstampedHolds(holdIds)
    return result
  }
  return { ok: true, orderId: result.orderId, paymentIntentId: result.paymentIntentId, amountCents: 0 }
}

async function replayFreeOrder(
  idempotencyKey: string,
  items: { ticketTypeId: string; quantity: number }[],
): Promise<{ orderId: string; paymentIntentId: string; amountCents: number } | null> {
  if (items.length < 1) return null
  const keys = items.map((_, index) => `${idempotencyKey}_${index}`)
  const holds = await getPrisma().inventoryHold.findMany({ where: { idempotencyKey: { in: keys } } })
  if (holds.length !== items.length) return null
  const byKey = new Map(holds.map((hold) => [hold.idempotencyKey, hold]))
  for (let index = 0; index < items.length; index += 1) {
    const hold = byKey.get(keys[index])
    if (!hold || hold.ticketTypeId !== items[index].ticketTypeId || hold.quantity !== items[index].quantity) return null
  }
  if (holds.some((hold) => hold.status === 'active')) return null
  const paymentIntentId = freePaymentIntentId(holds.map((hold) => hold.id))
  const order = await getPrisma().order.findUnique({ where: { stripePaymentIntentId: paymentIntentId } })
  if (!order) return null
  return { orderId: order.id, paymentIntentId, amountCents: order.totalCents }
}
