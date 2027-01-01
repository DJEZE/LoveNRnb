import { buyerFeeQuote } from './buyer-fee'
import { feeUnitsForHold, ticketsIssuedPerPurchase } from './bundle'
import { publicVisible, shownVisibility } from './visibility'
import { loadAutoReleaseIds } from './auto-release'
import { assertTestStripeKey, holdWindow, randomSuffix, requireEnv, siteOrigin } from './config'
import { getPrisma, isUniqueConflict } from './db'
import { heldAdmissions, lockTicketType, releaseExpiredEmbeddedHolds, releaseSignaledHolds } from './inventory'
import { consumeRateLimit } from './rate-limit'
import { stripePayments, type TicketPayments } from './payments'
import { clerkUserMetadata } from '@/lib/accounts/clerk-id'
import { metaMatchMetadata, type MetaMatchInput } from '@/lib/meta/events'
import { checkoutBuyerMetadata } from './buyer'
import { blockedEmailTldMessage } from './email-typo'
import { usableExternalUrl } from './posh'

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
const IDEMPOTENCY = /^[A-Za-z0-9_-]{8,200}$/

export type CheckoutInput = {
  ticketTypeId: string
  quantity: number
  name: string
  email: string
  phone?: string | null
  firstName?: string | null
  lastName?: string | null
  gender?: string | null
  idempotencyKey: string
  rateSubject: string
  clerkUserId?: string | null
  /** Facebook cookies, IP, user agent and hashed visitor ID, stored in Stripe metadata for the Meta server event. */
  attribution?: MetaMatchInput
}

export type CheckoutResult =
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
  checkoutUrl: string | null
  stripeCheckoutSessionId: string | null
  integrationSuffix: string
}

export async function createTicketCheckout(
  input: CheckoutInput,
  deps?: { payments?: TicketPayments; now?: Date },
): Promise<CheckoutResult> {
  assertTestStripeKey(requireEnv('STRIPE_SECRET_KEY'))
  const rate = await consumeRateLimit({
    route: 'POST /api/tickets/checkout',
    subject: input.rateSubject,
    now: deps?.now,
  })
  if (!rate.allowed) {
    return { ok: false, status: 429, error: 'Too many checkout attempts. Wait a few minutes and try again.', retryAt: rate.retryAt }
  }

  const name = input.name.trim()
  const email = input.email.trim().toLowerCase()
  const phone = input.phone?.trim() || null
  if (!IDEMPOTENCY.test(input.idempotencyKey)) {
    return { ok: false, status: 400, error: 'Missing a checkout key. Reload the page and try again.' }
  }
  if (!name || name.length > 120) return { ok: false, status: 400, error: 'Enter the name for the tickets.' }
  if (!EMAIL.test(email) || email.length > 200) return { ok: false, status: 400, error: 'Enter a valid email address.' }
  const blockedEmail = blockedEmailTldMessage(email)
  if (blockedEmail) return { ok: false, status: 400, error: blockedEmail }
  if (phone && phone.length > 40) return { ok: false, status: 400, error: 'Phone number is too long.' }
  if (!Number.isInteger(input.quantity) || input.quantity < 1) {
    return { ok: false, status: 400, error: 'Choose how many tickets you want.' }
  }

  const prisma = getPrisma()
  const prior = await prisma.inventoryHold.findUnique({ where: { idempotencyKey: input.idempotencyKey } })
  if (prior) {
    if (prior.ticketTypeId !== input.ticketTypeId || prior.quantity !== input.quantity || prior.buyerEmail !== email) {
      return { ok: false, status: 409, error: 'This checkout was already used for a different order. Reload the page and try again.' }
    }
    const priorUrl = usableExternalUrl(prior.checkoutUrl)
    if (priorUrl && prior.status === 'active') return { ok: true, url: priorUrl }
    if (prior.status !== 'active') {
      return { ok: false, status: 409, error: 'This checkout expired. Reload the page and try again.' }
    }
  }

  const reserved = prior
    ? { hold: prior }
    : await reserveHold({
      ticketTypeId: input.ticketTypeId,
      quantity: input.quantity,
      name,
      email,
      phone,
      idempotencyKey: input.idempotencyKey,
      now: deps?.now ?? new Date(),
    })
  if (!('hold' in reserved)) return reserved

  return openStripeSession(reserved.hold, deps?.payments ?? stripePayments(), {
    ...checkoutBuyerMetadata({
      name,
      firstName: input.firstName,
      lastName: input.lastName,
      phone,
      gender: input.gender,
    }),
    ...clerkUserMetadata(input.clerkUserId),
    ...metaMatchMetadata(input.attribution ?? {}),
  })
}

async function reserveHold(input: {
  ticketTypeId: string
  quantity: number
  name: string
  email: string
  phone: string | null
  idempotencyKey: string
  now: Date
}): Promise<{ hold: HoldRecord } | CheckoutResult> {
  const prisma = getPrisma()
  const autoIds = await loadAutoReleaseIds(prisma, [input.ticketTypeId])
  try {
    return await prisma.$transaction(async (tx) => {
      const existing = await tx.inventoryHold.findUnique({ where: { idempotencyKey: input.idempotencyKey } })
      if (existing) return { hold: existing }

      const tierExists = await tx.ticketType.findUnique({
        where: { id: input.ticketTypeId },
        select: { id: true },
      })
      if (!tierExists) {
        return { ok: false, status: 404, error: 'Ticket not found' } as CheckoutResult
      }
      await lockTicketType(tx, input.ticketTypeId)
      await releaseSignaledHolds(tx, input.ticketTypeId, input.now)
      await releaseExpiredEmbeddedHolds(tx, input.ticketTypeId, input.now)
      const tier = await tx.ticketType.findUnique({
        where: { id: input.ticketTypeId },
        include: { event: true },
      })
      if (!tier || !tier.isActive || tier.presaleOnly || !publicVisible(tier.kind)) {
        return { ok: false, status: 404, error: 'Ticket not found' } as CheckoutResult
      }
      if (shownVisibility(tier, autoIds.has(tier.id), input.now) === 'hidden') {
        return { ok: false, status: 404, error: 'Ticket not found' } as CheckoutResult
      }
      const event = tier.event
      if (event.status !== 'published' || event.confirmation !== 'founder_confirmed') {
        return { ok: false, status: 404, error: 'Ticket not found' } as CheckoutResult
      }
      if (event.salesMode !== 'onsale') {
        return { ok: false, status: 409, error: 'Tickets are not on sale for this event.' } as CheckoutResult
      }
      if (event.feeMode !== 'all_in') {
        return { ok: false, status: 409, error: 'This event is not using all-in pricing.' } as CheckoutResult
      }
      if (tier.saleStartsAt && tier.saleStartsAt > input.now) {
        return { ok: false, status: 409, error: 'Sale has not started.' } as CheckoutResult
      }
      if (tier.saleEndsAt && tier.saleEndsAt <= input.now) {
        return { ok: false, status: 409, error: 'Sale has ended.' } as CheckoutResult
      }
      const perPurchase = ticketsIssuedPerPurchase(tier)
      if (perPurchase < 1) {
        return { ok: false, status: 409, error: 'That tier does not admit anyone.' } as CheckoutResult
      }
      if (input.quantity < tier.minPerOrder || input.quantity > tier.maxPerOrder) {
        return {
          ok: false,
          status: 400,
          error: `Choose between ${tier.minPerOrder} and ${tier.maxPerOrder}.`,
        } as CheckoutResult
      }

      const admissions = input.quantity * perPurchase
      const held = await heldAdmissions(tx, tier.id)
      const remaining = tier.inventoryCap - tier.soldCount - held
      if (admissions > remaining) {
        return {
          ok: false,
          status: 409,
          error: remaining <= 0 ? 'Sold out.' : `Only ${remaining} left.`,
          remaining: Math.max(0, remaining),
        } as CheckoutResult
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
    const winner = await prisma.inventoryHold.findUnique({ where: { idempotencyKey: input.idempotencyKey } })
    if (!winner) throw error
    return { hold: winner }
  }
}

async function openStripeSession(hold: HoldRecord, payments: TicketPayments, buyerMetadata: Record<string, string>): Promise<CheckoutResult> {
  const prisma = getPrisma()
  const existingUrl = usableExternalUrl(hold.checkoutUrl)
  if (existingUrl && hold.stripeCheckoutSessionId) return { ok: true, url: existingUrl }

  const tier = await prisma.ticketType.findUnique({
    where: { id: hold.ticketTypeId },
    include: { event: true },
  })
  if (!tier) return { ok: false, status: 404, error: 'Ticket not found' }

  const origin = siteOrigin()
  const window = holdWindow(Date.now())
  try {
    const session = await payments.createCheckoutSession({
      holdId: hold.id,
      idempotencyKey: `hold_${hold.id}`,
      integrationIdentifier: `lovenrnb_tickets_${hold.integrationSuffix}`,
      expiresAt: window.expiresAt,
      customerEmail: hold.buyerEmail,
      eventName: tier.event.name,
      tierName: tier.name,
      unitAmountCents: hold.unitPriceCents,
      quantity: hold.quantity,
      currency: tier.currency,
      feeCents: buyerFeeQuote(hold.quantity * hold.unitPriceCents, feeUnitsForHold(hold, tier)).feeCents,
      successUrl: `${origin}/buy/success?session_id={CHECKOUT_SESSION_ID}`,
      cancelUrl: `${origin}/buy/${tier.event.slug}?canceled=1`,
      sample: tier.event.isSample,
      metadata: {
        hold_id: hold.id,
        event_id: tier.event.id,
        ticket_type_id: tier.id,
        quantity: String(hold.quantity),
        admissions: String(hold.admissions),
        ...buyerMetadata,
      },
    })
    await prisma.inventoryHold.update({
      where: { id: hold.id },
      data: {
        stripeCheckoutSessionId: session.id,
        checkoutUrl: session.url,
        expiresAt: window.expiresAt,
        graceUntil: window.graceUntil,
      },
    })
    return { ok: true, url: session.url }
  } catch (error) {
    const fresh = await prisma.inventoryHold.findUnique({ where: { id: hold.id } })
    if (fresh && fresh.status === 'active' && !fresh.stripeCheckoutSessionId) {
      // No Checkout session exists, so Stripe will never send session.expired.
      await prisma.inventoryHold.update({ where: { id: hold.id }, data: { status: 'released' } })
    }
    const message = error instanceof Error ? error.message : 'Checkout failed'
    console.error(JSON.stringify({
      level: 'error',
      msg: 'ticket_checkout_session_failed',
      holdId: hold.id,
      error: message.slice(0, 300),
    }))
    return { ok: false, status: 502, error: 'Stripe could not open checkout. No charge was made.' }
  }
}
