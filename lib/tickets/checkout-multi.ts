import { buyerFeeQuote } from './buyer-fee'
import { feeUnitsForHold, ticketsIssuedPerPurchase } from './bundle'
import { publicVisible } from './visibility'
import { assertTestStripeKey, holdWindow, randomSuffix, requireEnv, siteOrigin } from './config'
import { getPrisma, isUniqueConflict } from './db'
import { heldAdmissions, lockTicketType, releaseExpiredEmbeddedHolds, releaseSignaledHolds } from './inventory'
import { consumeRateLimit } from './rate-limit'
import { stripePayments, type TicketPayments } from './payments'
import { clerkUserMetadata } from '@/lib/accounts/clerk-id'
import { checkoutBuyerMetadata } from './buyer'
import { usableExternalUrl } from './posh'

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
const IDEMPOTENCY = /^[A-Za-z0-9_-]{8,200}$/

export type MultiCheckoutItem = {
  ticketTypeId: string
  quantity: number
}

export type MultiCheckoutInput = {
  items: MultiCheckoutItem[]
  name: string
  email: string
  phone?: string | null
  firstName?: string | null
  lastName?: string | null
  gender?: string | null
  idempotencyKey: string
  rateSubject: string
  clerkUserId?: string | null
}

export type MultiCheckoutResult =
  | { ok: true; url: string }
  | { ok: false; status: number; error: string; retryAt?: Date; remaining?: number }

type HoldRecord = {
  id: string
  ticketTypeId: string
  quantity: number
  admits: number
  admissions: number
  unitPriceCents: number
  status: string
  expiresAt: Date
  buyerEmail: string
  buyerName: string
  integrationSuffix: string
  checkoutUrl: string | null
  stripeCheckoutSessionId: string | null
  stripePaymentIntentId: string | null
}

export const MULTI_CHECKOUT_RATE_ROUTE = 'POST /api/tickets/checkout-multi'

/** Shared hold reservation for hosted Checkout and the on-page PaymentIntent. */
export async function reserveMultiHolds(
  input: MultiCheckoutInput,
  now = new Date(),
): Promise<{ ok: true; holds: HoldRecord[] } | Exclude<MultiCheckoutResult, { ok: true }>> {
  if (!Array.isArray(input.items) || input.items.length === 0 || input.items.length > 10) {
    return { ok: false, status: 400, error: 'Choose at least one ticket type (max 10).' }
  }

  const name = input.name.trim()
  const email = input.email.trim().toLowerCase()
  const phone = input.phone?.trim() || null

  if (!IDEMPOTENCY.test(input.idempotencyKey)) {
    return { ok: false, status: 400, error: 'Missing a checkout key. Reload the page and try again.' }
  }
  if (!name || name.length > 120) return { ok: false, status: 400, error: 'Enter the name for the tickets.' }
  if (!EMAIL.test(email) || email.length > 200) return { ok: false, status: 400, error: 'Enter a valid email address.' }
  if (phone && phone.length > 40) return { ok: false, status: 400, error: 'Phone number is too long.' }

  for (const item of input.items) {
    if (!Number.isInteger(item.quantity) || item.quantity < 1) {
      return { ok: false, status: 400, error: 'Each quantity must be at least 1.' }
    }
  }

  const holds: HoldRecord[] = []
  const prisma = getPrisma()

  for (let i = 0; i < input.items.length; i++) {
    const item = input.items[i]
    const itemKey = `${input.idempotencyKey}_${i}`

    const prior = await prisma.inventoryHold.findUnique({ where: { idempotencyKey: itemKey } })
    if (prior) {
      if (
        prior.ticketTypeId !== item.ticketTypeId ||
        prior.quantity !== item.quantity ||
        prior.buyerEmail !== email
      ) {
        return { ok: false, status: 409, error: 'This checkout was already used for a different order. Reload and try again.' }
      }
      if (prior.status !== 'active') {
        return { ok: false, status: 409, error: 'This checkout expired. Reload the page and try again.' }
      }
      holds.push(prior)
      continue
    }

    const reserved = await reserveSingleHold({
      ticketTypeId: item.ticketTypeId,
      quantity: item.quantity,
      name,
      email,
      phone,
      idempotencyKey: itemKey,
      now,
    })
    if (!('hold' in reserved)) return reserved
    holds.push(reserved.hold)
  }

  if (holds.some((hold) => hold.status !== 'active')) {
    return { ok: false, status: 409, error: 'This checkout expired. Reload the page and try again.' }
  }
  return { ok: true, holds }
}

async function reserveSingleHold(input: {
  ticketTypeId: string
  quantity: number
  name: string
  email: string
  phone: string | null
  idempotencyKey: string
  now: Date
}): Promise<{ hold: HoldRecord } | Exclude<MultiCheckoutResult, { ok: true }>> {
  const prisma = getPrisma()
  try {
    return await prisma.$transaction(async (tx) => {
      const existing = await tx.inventoryHold.findUnique({ where: { idempotencyKey: input.idempotencyKey } })
      if (existing) return { hold: existing }

      const tierExists = await tx.ticketType.findUnique({ where: { id: input.ticketTypeId }, select: { id: true } })
      if (!tierExists) return { ok: false, status: 404, error: 'Ticket not found' }

      await lockTicketType(tx, input.ticketTypeId)
      await releaseSignaledHolds(tx, input.ticketTypeId, input.now)
      await releaseExpiredEmbeddedHolds(tx, input.ticketTypeId, input.now)

      const tier = await tx.ticketType.findUnique({ where: { id: input.ticketTypeId }, include: { event: true } })
      if (!tier || !tier.isActive || tier.presaleOnly || !publicVisible(tier.kind)) {
        return { ok: false, status: 404, error: 'Ticket not found' } as Exclude<MultiCheckoutResult, { ok: true }>
      }
      const event = tier.event
      if (event.status !== 'published' || event.confirmation !== 'founder_confirmed') {
        return { ok: false, status: 404, error: 'Ticket not found' } as Exclude<MultiCheckoutResult, { ok: true }>
      }
      if (event.salesMode !== 'onsale') {
        return { ok: false, status: 409, error: 'Tickets are not on sale for this event.' } as Exclude<MultiCheckoutResult, { ok: true }>
      }
      if (event.feeMode !== 'all_in') {
        return { ok: false, status: 409, error: 'This event is not using all-in pricing.' } as Exclude<MultiCheckoutResult, { ok: true }>
      }
      if (tier.saleStartsAt && tier.saleStartsAt > input.now) {
        return { ok: false, status: 409, error: 'Sale has not started for one of the selected tiers.' } as Exclude<MultiCheckoutResult, { ok: true }>
      }
      if (tier.saleEndsAt && tier.saleEndsAt <= input.now) {
        return { ok: false, status: 409, error: 'Sale has ended for one of the selected tiers.' } as Exclude<MultiCheckoutResult, { ok: true }>
      }
      const perPurchase = ticketsIssuedPerPurchase(tier)
      if (perPurchase < 1) {
        return { ok: false, status: 409, error: 'That tier does not admit anyone.' } as Exclude<MultiCheckoutResult, { ok: true }>
      }
      if (input.quantity < tier.minPerOrder || input.quantity > tier.maxPerOrder) {
        return { ok: false, status: 400, error: `Choose between ${tier.minPerOrder} and ${tier.maxPerOrder} for ${tier.name}.` } as Exclude<MultiCheckoutResult, { ok: true }>
      }

      const admissions = input.quantity * perPurchase
      const held = await heldAdmissions(tx, tier.id)
      const remaining = tier.inventoryCap - tier.soldCount - held
      if (admissions > remaining) {
        return {
          ok: false,
          status: 409,
          error: remaining <= 0 ? `${tier.name} is sold out.` : `Only ${remaining} left for ${tier.name}.`,
          remaining: Math.max(0, remaining),
        } as Exclude<MultiCheckoutResult, { ok: true }>
      }

      const window = holdWindow(input.now.getTime())
      const hold = await tx.inventoryHold.create({
        data: {
          ticketTypeId: tier.id,
          quantity: input.quantity,
          admits: perPurchase,
          admissions,
          unitPriceCents: tier.priceCents,
          status: 'active',
          expiresAt: window.expiresAt,
          graceUntil: window.graceUntil,
          idempotencyKey: input.idempotencyKey,
          integrationSuffix: randomSuffix(),
          buyerEmail: input.email,
          buyerName: input.name,
          buyerPhone: input.phone,
        },
      })
      return { hold }
    }, { timeout: 20_000, maxWait: 10_000 })
  } catch (error) {
    if (!isUniqueConflict(error)) throw error
    const winner = await getPrisma().inventoryHold.findUnique({ where: { idempotencyKey: input.idempotencyKey } })
    if (!winner) throw error
    return { hold: winner }
  }
}

export async function createMultiTicketCheckout(
  input: MultiCheckoutInput,
  deps?: { payments?: TicketPayments; now?: Date },
): Promise<MultiCheckoutResult> {
  assertTestStripeKey(requireEnv('STRIPE_SECRET_KEY'))
  const rate = await consumeRateLimit({
    route: MULTI_CHECKOUT_RATE_ROUTE,
    subject: input.rateSubject,
    now: deps?.now,
  })
  if (!rate.allowed) {
    return { ok: false, status: 429, error: 'Too many checkout attempts. Wait a few minutes and try again.', retryAt: rate.retryAt }
  }

  const reserved = await reserveMultiHolds(input, deps?.now ?? new Date())
  if (!reserved.ok) return reserved
  const holds = reserved.holds
  if (holds.some((hold) => hold.stripePaymentIntentId)) {
    return { ok: false, status: 409, error: 'This checkout was already used for a different order. Reload and try again.' }
  }

  // Hosted Checkout is the server fallback. The event page does not send buyers here.
  const existingSessionId = holds[0]?.stripeCheckoutSessionId
  if (existingSessionId && holds.every((hold) => hold.stripeCheckoutSessionId === existingSessionId)) {
    const url = usableExternalUrl(holds[0].checkoutUrl)
    if (url) return { ok: true, url }
  }

  return openMultiStripeSession(holds, deps?.payments ?? stripePayments(), {
    ...checkoutBuyerMetadata({
      name: input.name.trim(),
      firstName: input.firstName,
      lastName: input.lastName,
      phone: input.phone,
      gender: input.gender,
    }),
    ...clerkUserMetadata(input.clerkUserId),
  })
}

async function openMultiStripeSession(holds: HoldRecord[], payments: TicketPayments, buyerMetadata: Record<string, string>): Promise<MultiCheckoutResult> {
  const prisma = getPrisma()
  const holdIds = holds.map((h) => h.id)

  const tiers = await prisma.ticketType.findMany({
    where: { id: { in: holds.map((h) => h.ticketTypeId) } },
    include: { event: true },
  })
  if (tiers.length === 0) return { ok: false, status: 404, error: 'Ticket not found' }

  const tierMap = new Map(tiers.map((t) => [t.id, t]))
  const event = tiers[0].event
  const origin = siteOrigin()
  const window = holdWindow(Date.now())
  const idempotencyKey = `multi_${holdIds.join('_').slice(0, 180)}`

  try {
    const session = await payments.createMultiCheckoutSession({
      holdIds,
      idempotencyKey,
      integrationIdentifier: `lovenrnb_tickets_${holds[0].integrationSuffix}`,
      expiresAt: window.expiresAt,
      customerEmail: holds[0].buyerEmail,
      eventName: event.name,
      currency: tierMap.get(holds[0].ticketTypeId)?.currency ?? 'usd',
      feeCents: buyerFeeQuote(
        holds.reduce((sum, hold) => sum + hold.quantity * hold.unitPriceCents, 0),
        holds.reduce((sum, hold) => sum + feeUnitsForHold(hold, tierMap.get(hold.ticketTypeId)), 0),
      ).feeCents,
      lineItems: holds.map((hold) => {
        const tier = tierMap.get(hold.ticketTypeId)
        return {
          tierName: tier?.name ?? 'Ticket',
          unitAmountCents: hold.unitPriceCents,
          quantity: hold.quantity,
        }
      }),
      successUrl: `${origin}/buy/success?session_id={CHECKOUT_SESSION_ID}`,
      cancelUrl: `${origin}/buy/${event.slug}?canceled=1`,
      sample: event.isSample,
      metadata: {
        hold_ids: holdIds.join(','),
        event_id: event.id,
        ...buyerMetadata,
      },
    })

    // Stamp all holds with the same session ID
    await prisma.inventoryHold.updateMany({
      where: { id: { in: holdIds } },
      data: {
        stripeCheckoutSessionId: session.id,
        checkoutUrl: session.url,
        expiresAt: window.expiresAt,
        graceUntil: window.graceUntil,
      },
    })

    return { ok: true, url: session.url }
  } catch (error) {
    // Release holds that have no Stripe session yet
    await prisma.inventoryHold.updateMany({
      where: { id: { in: holdIds }, status: 'active', stripeCheckoutSessionId: null },
      data: { status: 'released' },
    })
    const message = error instanceof Error ? error.message : 'Checkout failed'
    console.error(JSON.stringify({
      level: 'error',
      msg: 'ticket_multi_checkout_session_failed',
      holdIds: holdIds.join(','),
      error: message.slice(0, 300),
    }))
    return { ok: false, status: 502, error: 'Stripe could not open checkout. No charge was made.' }
  }
}
