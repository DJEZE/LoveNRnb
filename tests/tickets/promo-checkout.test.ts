import './env'
import assert from 'node:assert/strict'
import crypto from 'node:crypto'
import { test } from 'node:test'
import { NextRequest } from 'next/server'
import { POST as validatePromo } from '../../app/api/tickets/promo-code/route'
import { POST as postQuote } from '../../app/api/tickets/quote/route'
import { buyerFeeQuote } from '../../lib/tickets/buyer-fee'
import { createMultiTicketCheckout } from '../../lib/tickets/checkout-multi'
import { getPrisma } from '../../lib/tickets/db'
import { createEmbeddedPayment } from '../../lib/tickets/embedded-payment'
import { completeFreePromoOrder } from '../../lib/tickets/free-order'
import { discountLineItems, priceLines } from '../../lib/tickets/order-pricing'
import { FREE_TICKET_PROMO_ERROR, PROMO_INVALID_ERROR, promoQuote } from '../../lib/tickets/promo'
import { processTicketWebhook } from '../../lib/tickets/webhook'
import { capturingSender, createTier, fakePayments, resetDb, serial } from './helpers'

test('promoQuote discounts the face, then recomputes the fee', () => {
  const threeOff = { discountType: 'fixed', discountValue: 300 }
  const early = promoQuote({ faceCents: 1000, feeUnits: 1, promo: threeOff })
  assert.equal(early.originalFaceCents, 1000)
  assert.equal(early.discountCents, 300)
  assert.equal(early.discountedFaceCents, 700)
  assert.equal(early.totalCents, 1010)
  assert.equal(early.feeCents, 310)
  assert.equal(early.originalFaceCents - early.discountCents + early.feeCents, early.totalCents)

  const ga = promoQuote({ faceCents: 2000, feeUnits: 1, promo: threeOff })
  assert.equal(ga.discountCents, 300)
  assert.equal(ga.discountedFaceCents, 1700)
  assert.equal(ga.totalCents, 2040)
  assert.equal(ga.feeCents, 340)
  assert.equal(ga.originalFaceCents - ga.discountCents + ga.feeCents, ga.totalCents)

  const percent = promoQuote({ faceCents: 2000, feeUnits: 1, promo: { discountType: 'percent', discountValue: 10 } })
  assert.equal(percent.discountCents, 200)
  assert.equal(percent.discountedFaceCents, 1800)
  assert.equal(percent.totalCents, buyerFeeQuote(1800, 1).totalCents)
  assert.equal(percent.feeCents, buyerFeeQuote(1800, 1).feeCents)

  const capped = promoQuote({ faceCents: 1000, feeUnits: 1, promo: { discountType: 'fixed', discountValue: 5000 } })
  assert.equal(capped.discountCents, 1000)
  assert.equal(capped.discountedFaceCents, 0)
  assert.equal(capped.feeCents, 0)
  assert.equal(capped.totalCents, 0)

  const free = promoQuote({ faceCents: 1000, feeUnits: 1, promo: { discountType: 'percent', discountValue: 100 } })
  assert.equal(free.discountCents, 1000)
  assert.equal(free.totalCents, 0)
  assert.equal(free.feeCents, 0)

  const oneCentLeft = promoQuote({ faceCents: 1000, feeUnits: 1, promo: { discountType: 'fixed', discountValue: 999 } })
  assert.equal(oneCentLeft.discountedFaceCents, 1)
  assert.ok(oneCentLeft.totalCents >= 50)
  assert.equal(oneCentLeft.originalFaceCents - oneCentLeft.discountCents + oneCentLeft.feeCents, oneCentLeft.totalCents)
})

test('a no-promo buyer fee is unchanged', () => {
  assert.equal(buyerFeeQuote(2000, 1).totalCents, 2349)
  assert.equal(buyerFeeQuote(1000, 1).totalCents, 1319)
})

function buyerDraft(tierId: string, key: string = crypto.randomUUID()) {
  return {
    items: [{ ticketTypeId: tierId, quantity: 1 }],
    firstName: 'Ada',
    lastName: 'Lovelace',
    email: 'promo@example.com',
    phone: '555-0100',
    gender: 'FEMALE',
    idempotencyKey: key,
    rateSubject: `promo-ip-${crypto.randomUUID()}`,
  }
}

serial('the page promo total equals the PaymentIntent, and a tampered discount is ignored', async () => {
  await resetDb()
  const { event, tier } = await createTier({ priceCents: 1000, cap: 20 })
  const promo = await getPrisma().promoCode.create({
    data: { eventId: event.id, code: 'TEST', discountType: 'fixed', discountValue: 300 },
  })
  const listed = await validatePromo(new NextRequest('http://localhost/api/tickets/promo-code', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({
      eventId: event.id,
      code: 'test',
      items: [{ ticketTypeId: tier.id, quantity: 1 }],
    }),
  }))
  assert.equal(listed.status, 200)
  const page = await listed.json() as { discountCents: number; feeCents: number; totalCents: number }
  assert.equal(page.discountCents, 300)
  assert.equal(page.feeCents, 310)
  assert.equal(page.totalCents, 1010)

  const payments = fakePayments()
  const tampered: Parameters<typeof createEmbeddedPayment>[0] & { discountCents: number } = {
    ...buyerDraft(tier.id),
    promoCodeId: promo.id,
    discountCents: 1,
  }
  const created = await createEmbeddedPayment(tampered, { payments: payments.payments })
  assert.equal(created.ok, true)
  if (!created.ok) return
  assert.equal(created.amountCents, page.totalCents)
  assert.equal(created.amountCents, 1010)
  assert.equal(payments.createdIntents[0].metadata.promo_code_id, promo.id)
  assert.equal(payments.createdIntents[0].metadata.discount_cents, '300')
  assert.equal(payments.createdIntents[0].metadata.fee_cents, '310')
  assert.equal((await getPrisma().promoCode.findUniqueOrThrow({ where: { id: promo.id } })).usedCount, 0)
})

serial('a reused PaymentIntent adopts the current promo instead of the old amount', async () => {
  await resetDb()
  const { event, tier } = await createTier({ priceCents: 1000, cap: 10 })
  const promo = await getPrisma().promoCode.create({
    data: { eventId: event.id, code: 'TEST', discountType: 'fixed', discountValue: 300 },
  })
  const payments = fakePayments()
  const key = `promo-reuse-${crypto.randomUUID()}`
  const first = await createEmbeddedPayment(buyerDraft(tier.id, key), { payments: payments.payments })
  const second = await createEmbeddedPayment({
    ...buyerDraft(tier.id, key),
    promoCodeId: promo.id,
  }, { payments: payments.payments })
  assert.equal(first.ok, true)
  assert.equal(second.ok, true)
  if (!first.ok || !second.ok) return
  assert.equal(first.amountCents, 1319)
  assert.equal(second.paymentIntentId, first.paymentIntentId)
  assert.equal(second.amountCents, 1010)
  assert.equal(payments.createdIntents.length, 1)
  assert.equal(payments.createdIntents[0].amountCents, 1010)
  assert.equal(payments.createdIntents[0].metadata.promo_code_id, promo.id)
  assert.equal(payments.createdIntents[0].metadata.discount_cents, '300')
})

serial('payment rejects inactive, expired, not-started, used-up, and other-event promos', async () => {
  await resetDb()
  const { event, tier } = await createTier({ priceCents: 2000, cap: 20 })
  const other = await createTier({ priceCents: 2000, cap: 5 })
  const past = new Date('2000-01-01T00:00:00.000Z')
  const future = new Date('2099-01-01T00:00:00.000Z')
  const prisma = getPrisma()
  const rows = await Promise.all([
    prisma.promoCode.create({ data: { eventId: event.id, code: 'OFF', discountType: 'fixed', discountValue: 300, isActive: false } }),
    prisma.promoCode.create({ data: { eventId: event.id, code: 'OLD', discountType: 'fixed', discountValue: 300, expiresAt: past } }),
    prisma.promoCode.create({ data: { eventId: event.id, code: 'LATER', discountType: 'fixed', discountValue: 300, startsAt: future } }),
    prisma.promoCode.create({ data: { eventId: event.id, code: 'MAXED', discountType: 'fixed', discountValue: 300, maxUses: 1, usedCount: 1 } }),
    prisma.promoCode.create({ data: { eventId: other.event.id, code: 'OTHER', discountType: 'fixed', discountValue: 300 } }),
  ])
  const payments = fakePayments()
  for (const promo of rows) {
    const result = await createEmbeddedPayment({
      ...buyerDraft(tier.id),
      promoCodeId: promo.id,
    }, { payments: payments.payments })
    assert.equal(result.ok, false)
    if (!result.ok) {
      assert.equal(result.status, 409)
      assert.equal(result.error, PROMO_INVALID_ERROR)
    }
  }
  assert.equal(payments.createdIntents.length, 0)
  const missing = await createEmbeddedPayment({
    ...buyerDraft(tier.id),
    promoCodeId: 'promo_missing',
  }, { payments: payments.payments })
  assert.equal(missing.ok, false)
  if (!missing.ok) assert.equal(missing.error, PROMO_INVALID_ERROR)
})

serial('fulfilling a discounted PaymentIntent stores the promo once, including a webhook retry', async () => {
  await resetDb()
  const { event, tier } = await createTier({ priceCents: 2000, cap: 5 })
  const promo = await getPrisma().promoCode.create({
    data: { eventId: event.id, code: 'TEST', discountType: 'fixed', discountValue: 300 },
  })
  const payments = fakePayments()
  const mail = capturingSender()
  const created = await createEmbeddedPayment({
    ...buyerDraft(tier.id),
    email: 'ga-promo@example.com',
    promoCodeId: promo.id,
  }, { payments: payments.payments })
  assert.equal(created.ok, true)
  if (!created.ok) return
  assert.equal(created.amountCents, 2040)
  const eventPayload = {
    id: 'evt_promo_paid',
    type: 'payment_intent.succeeded' as const,
    paymentIntent: {
      id: created.paymentIntentId,
      status: 'succeeded',
      amount: created.amountCents,
      currency: 'usd',
      metadata: payments.createdIntents[0].metadata,
    },
  }
  await processTicketWebhook(eventPayload, { payments: payments.payments, sender: mail.sender })
  await processTicketWebhook({ ...eventPayload, id: 'evt_promo_paid_retry' }, { payments: payments.payments, sender: mail.sender })
  assert.equal(await getPrisma().order.count(), 1)
  assert.equal(await getPrisma().ticket.count(), 1)
  const order = await getPrisma().order.findFirstOrThrow()
  assert.equal(order.status, 'paid')
  assert.equal(order.promoCodeId, promo.id)
  assert.equal(order.faceCents, 2000)
  assert.equal(order.discountCents, 300)
  assert.equal(order.buyerFeeCents, 340)
  assert.equal(order.totalCents, 2040)
  assert.equal(order.faceCents - order.discountCents + order.buyerFeeCents, order.totalCents)
  assert.equal((await getPrisma().promoCode.findUniqueOrThrow({ where: { id: promo.id } })).usedCount, 1)
  assert.equal(mail.sent.length, 1)
})

serial('a 100% code completes a free order once and a retry does not count again', async () => {
  await resetDb()
  const { event, tier } = await createTier({ priceCents: 1000, cap: 5 })
  const promo = await getPrisma().promoCode.create({
    data: { eventId: event.id, code: 'FREEBIRD', discountType: 'percent', discountValue: 100 },
  })
  const mail = capturingSender()
  const payments = fakePayments()
  const input = {
    ...buyerDraft(tier.id, `free-${crypto.randomUUID()}`),
    email: 'free@example.com',
    promoCodeId: promo.id,
  }
  const first = await completeFreePromoOrder(input, { payments: payments.payments, sender: mail.sender })
  const second = await completeFreePromoOrder(input, { payments: payments.payments, sender: mail.sender })
  assert.equal(first.ok, true)
  assert.equal(second.ok, true)
  if (!first.ok || !second.ok) return
  assert.equal(first.amountCents, 0)
  assert.equal(second.orderId, first.orderId)
  assert.equal(second.paymentIntentId, first.paymentIntentId)
  assert.match(first.paymentIntentId, /^pi_free_/)
  assert.equal(payments.createdIntents.length, 0)
  assert.equal(await getPrisma().order.count(), 1)
  assert.equal(await getPrisma().ticket.count(), 1)
  const order = await getPrisma().order.findFirstOrThrow({ include: { tickets: true } })
  assert.equal(order.status, 'paid')
  assert.equal(order.promoCodeId, promo.id)
  assert.equal(order.faceCents, 1000)
  assert.equal(order.discountCents, 1000)
  assert.equal(order.buyerFeeCents, 0)
  assert.equal(order.totalCents, 0)
  assert.equal(order.faceCents - order.discountCents + order.buyerFeeCents, order.totalCents)
  assert.equal(order.tickets.length, 1)
  assert.equal(order.tickets[0]?.status, 'issued')
  assert.equal(order.tickets[0]?.tokenVersion, 1)
  assert.equal((await getPrisma().promoCode.findUniqueOrThrow({ where: { id: promo.id } })).usedCount, 1)
  assert.equal(mail.sent.length, 1)
  assert.equal(mail.sent[0]?.attachments.some((file) => file.name.endsWith('.png')), true)
})

serial('promo codes do not apply to tickets that are already free', async () => {
  await resetDb()
  const { event, tier } = await createTier({ priceCents: 2000, cap: 10 })
  const guest = await getPrisma().ticketType.create({
    data: {
      eventId: event.id,
      name: 'Guest list',
      kind: 'ga',
      priceCents: 0,
      inventoryCap: 10,
      admits: 1,
      maxPerOrder: 4,
      minPerOrder: 1,
    },
  })
  const promo = await getPrisma().promoCode.create({
    data: { eventId: event.id, code: 'TEST', discountType: 'fixed', discountValue: 300 },
  })

  async function ask(items: { ticketTypeId: string; quantity: number }[]) {
    return validatePromo(new NextRequest('http://localhost/api/tickets/promo-code', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ eventId: event.id, code: 'TEST', items }),
    }))
  }

  const onlyFree = await ask([{ ticketTypeId: guest.id, quantity: 1 }])
  assert.equal(onlyFree.status, 409)
  assert.equal(((await onlyFree.json()) as { error: string }).error, FREE_TICKET_PROMO_ERROR)

  const mixed = await ask([
    { ticketTypeId: guest.id, quantity: 1 },
    { ticketTypeId: tier.id, quantity: 1 },
  ])
  assert.equal(mixed.status, 200)
  const body = await mixed.json() as { discountCents: number; feeCents: number; totalCents: number }
  const expected = promoQuote({ faceCents: 2000, feeUnits: 2, promo: { discountType: 'fixed', discountValue: 300 } })
  assert.equal(body.discountCents, 300)
  assert.equal(body.discountCents, expected.discountCents)
  assert.equal(body.feeCents, expected.feeCents)
  assert.equal(body.totalCents, expected.totalCents)
  assert.notEqual(body.totalCents, promoQuote({ faceCents: 2000, feeUnits: 1, promo: { discountType: 'fixed', discountValue: 300 } }).totalCents)

  const payments = fakePayments()
  const blocked = await createEmbeddedPayment({
    ...buyerDraft(guest.id),
    items: [{ ticketTypeId: guest.id, quantity: 1 }],
    promoCodeId: promo.id,
  }, { payments: payments.payments })
  assert.equal(blocked.ok, false)
  if (!blocked.ok) assert.equal(blocked.error, FREE_TICKET_PROMO_ERROR)
  assert.equal(payments.createdIntents.length, 0)
})

serial('no-promo checkout totals stay 2349 for GA and 1319 for early bird', async () => {
  await resetDb()
  const ga = await createTier({ priceCents: 2000, cap: 5, slug: 'ga-plain' })
  const early = await createTier({ priceCents: 1000, cap: 5, slug: 'early-plain' })
  const payments = fakePayments()

  async function quoted(tierId: string) {
    const res = await postQuote(new NextRequest('http://localhost/api/tickets/quote', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ items: [{ ticketTypeId: tierId, quantity: 1 }] }),
    }))
    assert.equal(res.status, 200)
    return (await res.json() as { totalCents: number }).totalCents
  }

  assert.equal(await quoted(ga.tier.id), 2349)
  assert.equal(await quoted(early.tier.id), 1319)
  const gaPay = await createEmbeddedPayment({
    ...buyerDraft(ga.tier.id),
    email: 'ga-plain@example.com',
  }, { payments: payments.payments })
  const earlyPay = await createEmbeddedPayment({
    ...buyerDraft(early.tier.id),
    email: 'early-plain@example.com',
  }, { payments: payments.payments })
  assert.equal(gaPay.ok, true)
  assert.equal(earlyPay.ok, true)
  if (!gaPay.ok || !earlyPay.ok) return
  assert.equal(gaPay.amountCents, 2349)
  assert.equal(earlyPay.amountCents, 1319)
  assert.equal(payments.createdIntents[0].metadata.promo_code_id, undefined)
  assert.equal(priceLines([{ unitPriceCents: 2000, quantity: 1, feeUnits: 1 }], null).totalCents, 2349)
  assert.equal(priceLines([{ unitPriceCents: 1000, quantity: 1, feeUnits: 1 }], null).totalCents, 1319)
})

serial('hosted checkout charges the promo quote and a full discount skips Stripe', async () => {
  await resetDb()
  const { event, tier } = await createTier({ priceCents: 1000, cap: 10 })
  const promo = await getPrisma().promoCode.create({
    data: { eventId: event.id, code: 'TEST', discountType: 'fixed', discountValue: 300 },
  })
  const full = await getPrisma().promoCode.create({
    data: { eventId: event.id, code: 'ALL', discountType: 'percent', discountValue: 100 },
  })
  const payments = fakePayments()
  const seen: { feeCents: number; lineItems: { unitAmountCents: number; quantity: number }[]; metadata: Record<string, string> }[] = []
  const original = payments.payments.createMultiCheckoutSession.bind(payments.payments)
  payments.payments.createMultiCheckoutSession = async (input) => {
    seen.push(input)
    return original(input)
  }
  const hosted = await createMultiTicketCheckout({
    items: [{ ticketTypeId: tier.id, quantity: 1 }],
    name: 'Ada Lovelace',
    firstName: 'Ada',
    lastName: 'Lovelace',
    email: 'hosted-promo@example.com',
    phone: '555-0100',
    gender: 'FEMALE',
    idempotencyKey: `hosted-${crypto.randomUUID()}`,
    rateSubject: `hosted-ip-${crypto.randomUUID()}`,
    promoCodeId: promo.id,
  }, { payments: payments.payments })
  assert.equal(hosted.ok, true)
  assert.equal(seen.length, 1)
  const lineSum = seen[0].lineItems.reduce((sum, line) => sum + line.unitAmountCents * line.quantity, 0)
  assert.equal(lineSum, 700)
  assert.equal(seen[0].feeCents, 310)
  assert.equal(lineSum + seen[0].feeCents, 1010)
  assert.equal(seen[0].metadata.promo_code_id, promo.id)
  assert.equal(seen[0].metadata.discount_cents, '300')
  assert.equal(discountLineItems([{ unitAmountCents: 1000, quantity: 1 }], 300)[0]?.unitAmountCents, 700)

  const mail = capturingSender()
  const freeHosted = await createMultiTicketCheckout({
    items: [{ ticketTypeId: tier.id, quantity: 1 }],
    name: 'Grace Hopper',
    firstName: 'Grace',
    lastName: 'Hopper',
    email: 'hosted-free@example.com',
    phone: '555-0101',
    gender: 'FEMALE',
    idempotencyKey: `hosted-free-${crypto.randomUUID()}`,
    rateSubject: `hosted-free-ip-${crypto.randomUUID()}`,
    promoCodeId: full.id,
  }, { payments: payments.payments, sender: mail.sender })
  assert.equal(freeHosted.ok, true)
  if (!freeHosted.ok) return
  assert.match(freeHosted.url, /payment_intent=pi_free_/)
  assert.equal(seen.length, 1)
  assert.equal(await getPrisma().ticket.count({ where: { ownerEmail: 'hosted-free@example.com' } }), 1)
  assert.equal((await getPrisma().promoCode.findUniqueOrThrow({ where: { id: full.id } })).usedCount, 1)
  assert.equal(mail.sent.length, 1)
})
