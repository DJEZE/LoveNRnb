import './env'
import assert from 'node:assert/strict'
import crypto from 'node:crypto'
import { NextRequest } from 'next/server'
import { POST as postQuote } from '../../app/api/tickets/quote/route'
import { buyerFeeQuote } from '../../lib/tickets/buyer-fee'
import { getPublicEventBySlug } from '../../lib/tickets/catalog'
import { getPrisma } from '../../lib/tickets/db'
import { createEmbeddedPayment } from '../../lib/tickets/embedded-payment'
import { decideEntry } from '../../lib/tickets/entry'
import { processTicketWebhook } from '../../lib/tickets/webhook'
import { loadSigningKeys, signTicketToken } from '../../lib/tickets/qr'
import type { PaymentIntentSnapshot } from '../../lib/tickets/stripe-events'
import { buyer, capturingSender, createTier, fakePayments, paidSession, resetDb, serial } from './helpers'

serial('a bundle fee counts every ticket, and the purchase has to fit', async () => {
  assert.equal(buyerFeeQuote(10000, 4).totalCents, 11154)
  assert.equal(buyerFeeQuote(10000, 4).feeCents, 1154)

  await resetDb()
  const { tier } = await createTier({ cap: 6, admits: 4, priceCents: 10000, maxPerOrder: 2 })
  await getPrisma().ticketType.update({ where: { id: tier.id }, data: { bundleSize: 4, admits: 4 } })
  const payments = fakePayments()
  const tooBig = await buyer(1, tier.id, payments.payments, 2)
  assert.equal(tooBig.ok, false)
  const fit = await buyer(2, tier.id, payments.payments, 1)
  assert.equal(fit.ok, true)
  const hold = await getPrisma().inventoryHold.findFirstOrThrow({ where: { status: 'active' } })
  assert.equal(hold.admissions, 4)
})

serial('a $30 2-pack quotes two tickets, charges that total, and cannot oversell the cap', async () => {
  await resetDb()
  const { event, tier } = await createTier({ cap: 2, admits: 2, priceCents: 3000, maxPerOrder: 2, slug: 'bundle-bogo' })
  const stored = await getPrisma().ticketType.findUniqueOrThrow({ where: { id: tier.id } })
  assert.equal(stored.bundleSize, 1)
  assert.equal(stored.admits, 2)

  const page = await getPublicEventBySlug(event.slug)
  const publicTier = page?.tiers.find((item) => item.id === tier.id)
  assert.equal(publicTier?.bundleSize, 2)
  assert.equal(publicTier?.admits, 2)

  const quoteRes = await postQuote(new NextRequest('http://localhost/api/tickets/quote', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ items: [{ ticketTypeId: tier.id, quantity: 1 }] }),
  }))
  assert.equal(quoteRes.status, 200)
  const quote = await quoteRes.json() as { subtotalCents: number; ticketCount: number; feeCents: number; totalCents: number }
  assert.equal(quote.subtotalCents, 3000)
  assert.equal(quote.ticketCount, 2)
  assert.equal(quote.feeCents, 533)
  assert.equal(quote.totalCents, 3533)
  assert.deepEqual(quote, { ...buyerFeeQuote(3000, 2), currency: 'usd' })

  const payments = fakePayments()
  const created = await createEmbeddedPayment({
    items: [{ ticketTypeId: tier.id, quantity: 1 }],
    firstName: 'Ada',
    lastName: 'Lovelace',
    email: 'bogo@example.com',
    phone: '555-0100',
    gender: 'FEMALE',
    idempotencyKey: `bogo-${crypto.randomUUID()}`,
    rateSubject: `bogo-ip-${crypto.randomUUID()}`,
  }, { payments: payments.payments })
  assert.equal(created.ok, true)
  if (!created.ok) return
  assert.equal(created.amountCents, quote.totalCents)
  assert.equal(payments.createdIntents[0]?.amountCents, quote.totalCents)
  assert.equal(payments.createdIntents[0]?.metadata.total_cents, '3533')
  assert.equal(payments.createdIntents[0]?.metadata.fee_cents, '533')

  const hold = await getPrisma().inventoryHold.findFirstOrThrow()
  assert.equal(hold.quantity, 1)
  assert.equal(hold.admits, 2)
  assert.equal(hold.admissions, 2)

  const blocked = await createEmbeddedPayment({
    items: [{ ticketTypeId: tier.id, quantity: 1 }],
    firstName: 'Grace',
    lastName: 'Hopper',
    email: 'second@example.com',
    phone: '555-0101',
    gender: 'MALE',
    idempotencyKey: `bogo-2-${crypto.randomUUID()}`,
    rateSubject: `bogo-ip-2-${crypto.randomUUID()}`,
  }, { payments: payments.payments })
  assert.equal(blocked.ok, false)
  if (!blocked.ok) assert.equal(blocked.status, 409)

  const paymentIntent: PaymentIntentSnapshot = {
    id: created.paymentIntentId,
    status: 'succeeded',
    amount: created.amountCents,
    currency: 'usd',
    metadata: {
      hold_ids: hold.id,
      buyer_first_name: 'Ada',
      buyer_last_name: 'Lovelace',
      buyer_phone: '555-0100',
    },
  }
  const mail = capturingSender()
  await processTicketWebhook({
    id: 'evt_bogo_paid',
    type: 'payment_intent.succeeded',
    paymentIntent,
  }, { payments: payments.payments, sender: mail.sender })
  assert.equal(await getPrisma().ticket.count(), 2)
  assert.equal(await getPrisma().order.count(), 1)
  const order = await getPrisma().order.findFirstOrThrow()
  assert.equal(order.totalCents, 3533)
  assert.equal(order.buyerFeeCents, 533)
  assert.equal(order.faceCents, 3000)
  assert.equal((await getPrisma().ticketType.findUniqueOrThrow({ where: { id: tier.id } })).soldCount, 2)

  const after = await createEmbeddedPayment({
    items: [{ ticketTypeId: tier.id, quantity: 1 }],
    firstName: 'Grace',
    lastName: 'Hopper',
    email: 'third@example.com',
    phone: '555-0102',
    gender: 'PREFER_NOT_TO_SAY',
    idempotencyKey: `bogo-3-${crypto.randomUUID()}`,
    rateSubject: `bogo-ip-3-${crypto.randomUUID()}`,
  }, { payments: payments.payments })
  assert.equal(after.ok, false)
})

serial('a paid bundle issues one QR per ticket, once, and each scans on its own', async () => {
  await resetDb()
  const { tier, event } = await createTier({ cap: 8, admits: 4, priceCents: 10000, maxPerOrder: 1 })
  await getPrisma().ticketType.update({ where: { id: tier.id }, data: { bundleSize: 4, admits: 4 } })
  const payments = fakePayments()
  const mail = capturingSender()
  assert.equal((await buyer(1, tier.id, payments.payments, 1)).ok, true)
  const hold = await getPrisma().inventoryHold.findFirstOrThrow()
  const session = paidSession(hold)
  const webhook = {
    id: 'evt_bundle_once',
    type: 'checkout.session.completed' as const,
    session,
  }
  await processTicketWebhook(webhook, { payments: payments.payments, sender: mail.sender })
  await processTicketWebhook(webhook, { payments: payments.payments, sender: mail.sender })
  const tickets = await getPrisma().ticket.findMany({ orderBy: { id: 'asc' } })
  assert.equal(tickets.length, 4)
  assert.equal(await getPrisma().order.count(), 1)
  assert.equal(event.id, tickets[0].eventId)

  const keys = loadSigningKeys()
  for (const ticket of tickets) {
    const token = signTicketToken({ tid: ticket.id, eid: ticket.eventId, v: ticket.tokenVersion, kid: keys.kid }, keys)
    const first = await decideEntry(token)
    assert.equal(first.ok, true)
    await getPrisma().ticket.update({ where: { id: ticket.id }, data: { status: 'checked_in', checkedInAt: new Date() } })
    const again = await decideEntry(token)
    assert.equal(again.ok, false)
    if (!again.ok) assert.equal(again.reason, 'checked_in')
  }
})
