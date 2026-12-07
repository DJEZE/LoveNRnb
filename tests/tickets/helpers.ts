import './env'
import crypto from 'node:crypto'
import { after, test } from 'node:test'
import { buyerFeeQuote } from '../../lib/tickets/buyer-fee'
import { getPrisma } from '../../lib/tickets/db'
import type { EmailSender, OutboundEmail } from '../../lib/tickets/email'
import type { TicketPayments } from '../../lib/tickets/payments'
import type { SessionSnapshot } from '../../lib/tickets/stripe-events'

let chain = Promise.resolve()

export function serial(name: string, fn: () => Promise<void>) {
  test(name, async () => {
    const run = chain.then(fn, fn)
    chain = run.then(() => undefined, () => undefined)
    await run
  })
}

after(async () => {
  await chain
  await getPrisma().$disconnect()
})

export async function resetDb() {
  const url = process.env.DATABASE_URL ?? ''
  if (!/localhost|127\.0\.0\.1/.test(url)) {
    throw new Error('Refusing to reset a non-local database.')
  }
  await getPrisma().$executeRawUnsafe(`
    TRUNCATE TABLE
      ticket_transfer_logs,
      ticket_transfers,
      ticket_access_audits,
      ticket_access_sessions,
      ticket_access_codes,
      order_claim_codes,
      saved_events,
      customer_sessions,
      email_verify_tokens,
      password_reset_tokens,
      customers,
      ticket_emails,
      scan_overrides,
      refunds,
      disputes,
      tickets,
      order_items,
      orders,
      inventory_holds,
      ticket_types,
      ticket_groups,
      webhook_events,
      events,
      venues,
      rate_limit_buckets,
      ops_counters
    RESTART IDENTITY CASCADE
  `)
}

export async function createTier(input?: {
  cap?: number
  priceCents?: number
  admits?: number
  maxPerOrder?: number
  confirmation?: 'unconfirmed' | 'founder_confirmed'
  status?: 'draft' | 'published'
  doorsAt?: Date
  slug?: string
}) {
  const prisma = getPrisma()
  const venue = await prisma.venue.create({
    data: {
      name: 'The Example Hall',
      address: '100 Sample Street',
      city: 'Houston',
      state: 'TX',
      postalCode: '00000',
      timezone: 'America/Chicago',
    },
  })
  const doorsAt = input?.doorsAt ?? new Date('2099-09-10T02:00:00.000Z')
  const event = await prisma.event.create({
    data: {
      slug: input?.slug ?? `sample-${crypto.randomUUID()}`,
      name: 'SAMPLE EVENT - not real',
      status: input?.status ?? 'published',
      salesMode: 'onsale',
      venueId: venue.id,
      startsAt: doorsAt,
      endsAt: new Date(doorsAt.getTime() + 4 * 60 * 60 * 1000),
      doorsAt,
      agePolicy: '18+ event. Sample only.',
      description: 'Sample Artist and Sample DJ.',
      confirmation: input?.confirmation ?? 'founder_confirmed',
      feeMode: 'all_in',
      isSample: true,
      publishedAt: new Date(),
    },
  })
  const tier = await prisma.ticketType.create({
    data: {
      eventId: event.id,
      name: 'Sample GA',
      kind: input?.admits && input.admits > 1 ? 'group_bundle' : 'ga',
      priceCents: input?.priceCents ?? 2500,
      inventoryCap: input?.cap ?? 10,
      admits: input?.admits ?? 1,
      maxPerOrder: input?.maxPerOrder ?? 8,
      minPerOrder: 1,
    },
  })
  return { venue, event, tier }
}

export function fakePayments() {
  const sessions = new Map<string, { id: string; url: string }>()
  const intents = new Map<string, { id: string; clientSecret: string; amount: number; currency: string; status: string; metadata: Record<string, string> }>()
  const intentsById = new Map<string, { id: string; clientSecret: string; amount: number; currency: string; status: string; metadata: Record<string, string> }>()
  const createdIntents: { idempotencyKey: string; amountCents: number; currency: string; id: string; metadata: Record<string, string> }[] = []
  const refunds: { paymentIntentId: string; idempotencyKey: string }[] = []
  const refundIds = new Map<string, string>()
  const payments: TicketPayments = {
    async createCheckoutSession(input) {
      const existing = sessions.get(input.idempotencyKey)
      if (existing) return existing
      const created = {
        id: `cs_test_${input.holdId.replace(/[^a-zA-Z0-9]/g, '')}`,
        url: `https://checkout.stripe.test/${input.holdId}`,
      }
      sessions.set(input.idempotencyKey, created)
      return created
    },
    async createMultiCheckoutSession(input) {
      const existing = sessions.get(input.idempotencyKey)
      if (existing) return existing
      const created = {
        id: `cs_test_multi_${input.idempotencyKey.replace(/[^a-zA-Z0-9]/g, '').slice(0, 20)}`,
        url: `https://checkout.stripe.test/multi/${input.idempotencyKey}`,
      }
      sessions.set(input.idempotencyKey, created)
      return created
    },
    async createPaymentIntent(input) {
      const existing = intents.get(input.idempotencyKey)
      if (existing) return existing
      const created = {
        id: `pi_test_${createdIntents.length}_${input.idempotencyKey.replace(/[^a-zA-Z0-9]/g, '').slice(0, 20)}`,
        clientSecret: `pi_test_${createdIntents.length}_secret_test`,
        amount: input.amountCents,
        currency: input.currency,
        status: 'requires_payment_method',
        metadata: { ...input.metadata },
      }
      intents.set(input.idempotencyKey, created)
      intentsById.set(created.id, created)
      createdIntents.push({
        idempotencyKey: input.idempotencyKey,
        amountCents: input.amountCents,
        currency: input.currency,
        id: created.id,
        metadata: created.metadata,
      })
      return created
    },
    async updatePaymentIntent(input) {
      const current = intentsById.get(input.id)
      if (!current) return
      if (typeof input.amountCents === 'number') current.amount = input.amountCents
      if (input.metadata) current.metadata = { ...input.metadata }
      const recorded = createdIntents.find((intent) => intent.id === input.id)
      if (recorded) {
        if (typeof input.amountCents === 'number') recorded.amountCents = input.amountCents
        if (input.metadata) recorded.metadata = current.metadata
      }
    },
    async retrievePaymentIntent(id) {
      return intentsById.get(id) ?? null
    },
    async createRefund(input) {
      refunds.push(input)
      const existing = refundIds.get(input.idempotencyKey)
      if (existing) return { id: existing }
      const id = `re_${refunds.length}_${input.idempotencyKey.replace(/[^a-zA-Z0-9]/g, '').slice(0, 24)}`
      refundIds.set(input.idempotencyKey, id)
      return { id }
    },
  }
  function setIntentStatus(id: string, status: string) {
    const current = intentsById.get(id)
    if (!current) throw new Error(`No PaymentIntent ${id}`)
    current.status = status
  }
  return { payments, sessions, refunds, createdIntents, setIntentStatus }
}

export function capturingSender() {
  const sent: OutboundEmail[] = []
  let failuresLeft = 0
  const sender: EmailSender = async (message) => {
    if (failuresLeft > 0) {
      failuresLeft -= 1
      throw new Error('mailbox unavailable')
    }
    sent.push(message)
    return { providerMessageId: `msg_${sent.length}` }
  }
  return {
    sender,
    sent,
    failNext(count: number) {
      failuresLeft = count
    },
  }
}

export function paidSession(hold: {
  id: string
  quantity: number
  unitPriceCents: number
  admits?: number
  stripeCheckoutSessionId: string | null
}, amount?: number): SessionSnapshot {
  if (!hold.stripeCheckoutSessionId) throw new Error('Hold has no Checkout session')
  const perPurchase = Math.max(hold.admits ?? 1, 1)
  return {
    id: hold.stripeCheckoutSessionId,
    payment_status: 'paid',
    amount_total: amount ?? buyerFeeQuote(hold.quantity * hold.unitPriceCents, hold.quantity * perPurchase).totalCents,
    currency: 'usd',
    payment_intent: `pi_${hold.id}`,
    metadata: { hold_id: hold.id },
  }
}

export async function buyer(index: number, tierId: string, payments: TicketPayments, quantity = 1) {
  const { createTicketCheckout } = await import('../../lib/tickets/checkout')
  return createTicketCheckout({
    ticketTypeId: tierId,
    quantity,
    name: `Buyer ${index}`,
    email: `buyer${index}@example.com`,
    idempotencyKey: `buyer-${index}-${crypto.randomUUID()}`,
    rateSubject: `ip-${index}-${crypto.randomUUID()}`,
  }, { payments })
}
