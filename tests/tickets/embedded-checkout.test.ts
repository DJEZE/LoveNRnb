import assert from 'node:assert/strict'
import { test } from 'node:test'
import crypto from 'node:crypto'
import { paymentSurface } from '../../components/event/TicketSheet'
import { buyerFeeQuote } from '../../lib/tickets/buyer-fee'
import { createMultiTicketCheckout } from '../../lib/tickets/checkout-multi'
import { createEmbeddedPayment } from '../../lib/tickets/embedded-payment'
import { getPrisma } from '../../lib/tickets/db'
import { processTicketWebhook } from '../../lib/tickets/webhook'
import type { PaymentIntentSnapshot } from '../../lib/tickets/stripe-events'
import { buyer, capturingSender, createTier, fakePayments, paidSession, resetDb, serial } from './helpers'

test('a missing publishable key keeps hosted Checkout, and a set key uses the wallet sheet', () => {
  assert.equal(paymentSurface({
    allowEmbedded: true,
    publishableKey: '',
    totalCents: 4872,
    quoteReady: true,
  }), 'hosted')
  assert.equal(paymentSurface({
    allowEmbedded: true,
    publishableKey: 'pk_test_example',
    totalCents: 4872,
    quoteReady: true,
  }), 'embedded')
  assert.equal(paymentSurface({
    allowEmbedded: false,
    publishableKey: 'pk_test_example',
    totalCents: 4872,
    quoteReady: true,
  }), 'hosted')
  assert.equal(paymentSurface({
    allowEmbedded: true,
    publishableKey: 'pk_test_example',
    totalCents: null,
    quoteReady: false,
  }), 'pricing')
})

function draft(index: number, tierId: string, key: string = crypto.randomUUID()) {
  return {
    items: [{ ticketTypeId: tierId, quantity: 1 }],
    firstName: 'Ada',
    lastName: 'Lovelace',
    email: `wallet${index}@example.com`,
    phone: '555-0100',
    gender: 'FEMALE',
    idempotencyKey: key,
    rateSubject: `wallet-ip-${index}-${crypto.randomUUID()}`,
  }
}

function succeeded(id: string, holdId: string, amount: number, eventId = `evt_${id}`): {
  id: string
  type: 'payment_intent.succeeded'
  paymentIntent: PaymentIntentSnapshot
} {
  return {
    id: eventId,
    type: 'payment_intent.succeeded',
    paymentIntent: {
      id,
      status: 'succeeded',
      amount,
      currency: 'usd',
      metadata: {
        hold_ids: holdId,
        buyer_first_name: 'Ada',
        buyer_last_name: 'Lovelace',
        buyer_phone: '555-0100',
        buyer_gender: 'FEMALE',
      },
    },
  }
}

serial('embedded PaymentIntent amount equals the fee quote and retries reuse it', async () => {
  await resetDb()
  const { event, tier } = await createTier({ priceCents: 2500, cap: 20 })
  const vip = await getPrisma().ticketType.create({
    data: {
      eventId: event.id,
      name: 'Sample VIP',
      kind: 'vip',
      priceCents: 5000,
      inventoryCap: 20,
      admits: 1,
      maxPerOrder: 4,
      minPerOrder: 1,
    },
  })
  const payments = fakePayments()
  const quote = buyerFeeQuote(2500 + 5000, 2)
  const key = `embed-quote-${crypto.randomUUID()}`
  const input = {
    items: [
      { ticketTypeId: tier.id, quantity: 1 },
      { ticketTypeId: vip.id, quantity: 1 },
    ],
    firstName: 'Ada',
    lastName: 'Lovelace',
    email: 'quote@example.com',
    phone: '555-0100',
    gender: 'FEMALE',
    idempotencyKey: key,
    rateSubject: 'quote-ip',
  }
  const first = await createEmbeddedPayment(input, { payments: payments.payments })
  const second = await createEmbeddedPayment(input, { payments: payments.payments })
  assert.equal(first.ok, true)
  assert.equal(second.ok, true)
  if (!first.ok || !second.ok) return
  assert.equal(first.amountCents, quote.totalCents)
  assert.equal(first.currency, 'usd')
  assert.equal(second.paymentIntentId, first.paymentIntentId)
  assert.equal(second.amountCents, quote.totalCents)
  assert.equal(payments.createdIntents.length, 1)
  assert.equal(payments.createdIntents[0].amountCents, quote.totalCents)
  assert.equal(payments.createdIntents[0].metadata.total_cents, String(quote.totalCents))
  assert.equal(payments.createdIntents[0].metadata.fee_cents, String(quote.feeCents))
  assert.equal(await getPrisma().inventoryHold.count({ where: { status: 'active' } }), 2)
  const holds = await getPrisma().inventoryHold.findMany({ orderBy: { idempotencyKey: 'asc' } })
  assert.equal(holds.every((hold) => hold.stripePaymentIntentId === first.paymentIntentId), true)
  assert.equal(holds.every((hold) => hold.stripeCheckoutSessionId === null), true)
})

serial('duplicate payment_intent.succeeded issues tickets once', async () => {
  await resetDb()
  const { tier } = await createTier({ priceCents: 2500, cap: 5 })
  const payments = fakePayments()
  const mail = capturingSender()
  const created = await createEmbeddedPayment(draft(1, tier.id), { payments: payments.payments })
  assert.equal(created.ok, true)
  if (!created.ok) return
  const hold = await getPrisma().inventoryHold.findFirstOrThrow()
  const event = succeeded(created.paymentIntentId, hold.id, created.amountCents)
  await processTicketWebhook(event, { payments: payments.payments, sender: mail.sender })
  await processTicketWebhook(event, { payments: payments.payments, sender: mail.sender })
  await processTicketWebhook(
    succeeded(created.paymentIntentId, hold.id, created.amountCents, 'evt_pi_again'),
    { payments: payments.payments, sender: mail.sender },
  )
  assert.equal(await getPrisma().order.count(), 1)
  assert.equal(await getPrisma().ticket.count(), 1)
  const order = await getPrisma().order.findFirstOrThrow()
  assert.equal(order.status, 'paid')
  assert.equal(order.totalCents, created.amountCents)
  assert.equal(order.buyerFeeCents, buyerFeeQuote(2500, 1).feeCents)
  assert.equal(order.stripePaymentIntentId, created.paymentIntentId)
  assert.equal(order.stripeCheckoutSessionId, null)
  assert.equal(order.buyerFirstName, 'Ada')
  assert.equal(order.buyerLastName, 'Lovelace')
  assert.equal(order.phone, '555-0100')
  assert.equal(order.buyerGender, 'FEMALE')
  assert.equal(payments.createdIntents[0].metadata.buyer_gender, 'FEMALE')
  assert.equal((await getPrisma().inventoryHold.findUniqueOrThrow({ where: { id: hold.id } })).status, 'converted')
  assert.equal((await getPrisma().ticketType.findUniqueOrThrow({ where: { id: tier.id } })).soldCount, 1)
  assert.equal(mail.sent.length, 1)
})

serial('a Checkout session and payment_intent.succeeded do not double-issue', async () => {
  await resetDb()
  const { tier } = await createTier({ cap: 4 })
  const payments = fakePayments()
  const mail = capturingSender()
  assert.equal((await buyer(1, tier.id, payments.payments)).ok, true)
  const hold = await getPrisma().inventoryHold.findFirstOrThrow()
  const session = paidSession(hold)
  const paymentIntent: PaymentIntentSnapshot = {
    id: session.payment_intent ?? '',
    status: 'succeeded',
    amount: session.amount_total ?? 0,
    currency: 'usd',
    metadata: { hold_id: hold.id, buyer_first_name: 'Buyer', buyer_last_name: 'One' },
  }
  await processTicketWebhook({
    id: 'evt_session_first',
    type: 'checkout.session.completed',
    session,
  }, { payments: payments.payments, sender: mail.sender })
  await processTicketWebhook({
    id: 'evt_pi_after_session',
    type: 'payment_intent.succeeded',
    paymentIntent,
  }, { payments: payments.payments, sender: mail.sender })
  assert.equal(await getPrisma().ticket.count(), 1)
  assert.equal(await getPrisma().order.count(), 1)
  assert.equal(mail.sent.length, 1)

  await resetDb()
  const secondTier = await createTier({ cap: 4 })
  const secondPayments = fakePayments()
  const secondMail = capturingSender()
  assert.equal((await buyer(2, secondTier.tier.id, secondPayments.payments)).ok, true)
  const secondHold = await getPrisma().inventoryHold.findFirstOrThrow()
  const secondSession = paidSession(secondHold)
  await processTicketWebhook({
    id: 'evt_pi_first',
    type: 'payment_intent.succeeded',
    paymentIntent: {
      id: secondSession.payment_intent ?? '',
      status: 'succeeded',
      amount: secondSession.amount_total ?? 0,
      currency: 'usd',
      metadata: { hold_id: secondHold.id },
    },
  }, { payments: secondPayments.payments, sender: secondMail.sender })
  await processTicketWebhook({
    id: 'evt_session_second',
    type: 'checkout.session.completed',
    session: secondSession,
  }, { payments: secondPayments.payments, sender: secondMail.sender })

  assert.equal(await getPrisma().ticket.count(), 1)
  assert.equal(await getPrisma().order.count(), 1)
  assert.equal(secondMail.sent.length, 1)
})

serial('payment failure releases the embedded hold and a late success cannot oversell', async () => {
  await resetDb()
  const { tier } = await createTier({ cap: 1, priceCents: 2500 })
  const payments = fakePayments()
  const mail = capturingSender()
  const first = await createEmbeddedPayment(draft(1, tier.id), { payments: payments.payments })
  assert.equal(first.ok, true)
  if (!first.ok) return
  const blocked = await createEmbeddedPayment(draft(2, tier.id), { payments: payments.payments })
  assert.equal(blocked.ok, false)
  if (blocked.ok) return
  assert.equal(blocked.status, 409)

  const hold = await getPrisma().inventoryHold.findFirstOrThrow({ where: { buyerEmail: 'wallet1@example.com' } })
  await processTicketWebhook({
    id: 'evt_fail',
    type: 'payment_intent.payment_failed',
    paymentIntent: {
      id: first.paymentIntentId,
      status: 'requires_payment_method',
      amount: first.amountCents,
      currency: 'usd',
      metadata: { hold_ids: hold.id },
    },
  }, { payments: payments.payments, sender: mail.sender })
  assert.equal((await getPrisma().inventoryHold.findUniqueOrThrow({ where: { id: hold.id } })).status, 'released')

  const second = await createEmbeddedPayment(draft(2, tier.id, crypto.randomUUID()), { payments: payments.payments })
  assert.equal(second.ok, true)
  if (!second.ok) return
  const secondHold = await getPrisma().inventoryHold.findFirstOrThrow({ where: { buyerEmail: 'wallet2@example.com' } })
  await processTicketWebhook(
    succeeded(second.paymentIntentId, secondHold.id, second.amountCents, 'evt_second_paid'),
    { payments: payments.payments, sender: mail.sender },
  )
  await processTicketWebhook(
    succeeded(first.paymentIntentId, hold.id, first.amountCents, 'evt_late_paid'),
    { payments: payments.payments, sender: mail.sender },
  )
  await processTicketWebhook(
    succeeded(first.paymentIntentId, hold.id, first.amountCents, 'evt_late_paid'),
    { payments: payments.payments, sender: mail.sender },
  )

  const tickets = await getPrisma().ticket.findMany()
  assert.equal(tickets.length, 1)
  assert.equal(tickets[0].ownerEmail, 'wallet2@example.com')
  assert.equal((await getPrisma().ticketType.findUniqueOrThrow({ where: { id: tier.id } })).soldCount, 1)
  const refunded = await getPrisma().order.findFirstOrThrow({ where: { email: 'wallet1@example.com' } })
  assert.equal(refunded.status, 'refunded')
  assert.equal(refunded.failureReason, 'sold_out_at_payment')
  assert.equal(payments.refunds.length, 1)
})

serial('canceled embedded holds are released and hosted checkout holds are not', async () => {
  await resetDb()
  const { tier } = await createTier({ cap: 4 })
  const payments = fakePayments()
  const mail = capturingSender()
  const embedded = await createEmbeddedPayment(draft(3, tier.id), { payments: payments.payments })
  assert.equal(embedded.ok, true)
  if (!embedded.ok) return
  assert.equal((await buyer(4, tier.id, payments.payments)).ok, true)
  const hosted = await getPrisma().inventoryHold.findFirstOrThrow({ where: { buyerEmail: 'buyer4@example.com' } })
  const walletHold = await getPrisma().inventoryHold.findFirstOrThrow({ where: { buyerEmail: 'wallet3@example.com' } })

  await processTicketWebhook({
    id: 'evt_cancel_wallet',
    type: 'payment_intent.canceled',
    paymentIntent: {
      id: embedded.paymentIntentId,
      status: 'canceled',
      amount: embedded.amountCents,
      currency: 'usd',
      metadata: { hold_ids: walletHold.id },
    },
  }, { payments: payments.payments, sender: mail.sender })
  await processTicketWebhook({
    id: 'evt_fail_hosted',
    type: 'payment_intent.payment_failed',
    paymentIntent: {
      id: `pi_${hosted.id}`,
      status: 'requires_payment_method',
      amount: 100,
      currency: 'usd',
      metadata: { hold_id: hosted.id },
    },
  }, { payments: payments.payments, sender: mail.sender })

  assert.equal((await getPrisma().inventoryHold.findUniqueOrThrow({ where: { id: walletHold.id } })).status, 'released')
  assert.equal((await getPrisma().inventoryHold.findUniqueOrThrow({ where: { id: hosted.id } })).status, 'active')
  assert.equal(await getPrisma().ticket.count(), 0)
})

serial('wallet billing details fill the order, every ticket, and the confirmation email', async () => {
  await resetDb()
  const { tier } = await createTier({ priceCents: 2000, cap: 5 })
  const payments = fakePayments()
  const mail = capturingSender()
  const created = await createEmbeddedPayment(draft(9, tier.id), { payments: payments.payments })
  assert.equal(created.ok, true)
  if (!created.ok) return
  assert.equal(payments.createdIntents[0].metadata.buyer_first_name, 'Ada')
  assert.equal(payments.createdIntents[0].metadata.buyer_email, 'wallet9@example.com')
  assert.equal(payments.createdIntents[0].metadata.buyer_phone, '555-0100')
  const hold = await getPrisma().inventoryHold.findFirstOrThrow()
  await processTicketWebhook({
    id: 'evt_billing_wallet',
    type: 'payment_intent.succeeded',
    paymentIntent: {
      id: created.paymentIntentId,
      status: 'succeeded',
      amount: created.amountCents,
      currency: 'usd',
      metadata: { hold_ids: hold.id },
      billing: { name: 'Grace Hopper', email: 'Grace@Wallet.test', phone: '+1 713-555-0199' },
    },
  }, { payments: payments.payments, sender: mail.sender })
  const order = await getPrisma().order.findFirstOrThrow()
  assert.equal(order.name, 'Grace Hopper')
  assert.equal(order.buyerFirstName, 'Grace')
  assert.equal(order.buyerLastName, 'Hopper')
  assert.equal(order.email, 'grace@wallet.test')
  assert.equal(order.phone, '+1 713-555-0199')
  assert.equal(order.buyerPhone, '+1 713-555-0199')
  const tickets = await getPrisma().ticket.findMany()
  assert.equal(tickets.length, 1)
  assert.equal(tickets[0].ownerName, 'Grace Hopper')
  assert.equal(tickets[0].ownerEmail, 'grace@wallet.test')
  assert.equal(tickets[0].ownerPhone, '+1 713-555-0199')
  assert.equal(mail.sent.length, 1)
  assert.match(mail.sent[0].text, /Grace Hopper/)
  assert.match(mail.sent[0].text, /grace@wallet.test/)
  assert.match(mail.sent[0].text, /\+1 713-555-0199/)
  assert.equal(mail.sent[0].to, 'grace@wallet.test')
  assert.equal(await getPrisma().order.count(), 1)
  assert.equal(await getPrisma().ticket.count(), 1)
})

serial('draft events and the shared checkout rate limit reject embedded payment', async () => {
  await resetDb()
  const payments = fakePayments()
  const draftEvent = await createTier({ status: 'draft', slug: 'draft-wallet', cap: 5 })
  const hidden = await createEmbeddedPayment(draft(1, draftEvent.tier.id), { payments: payments.payments })
  assert.equal(hidden.ok, false)
  if (!hidden.ok) assert.equal(hidden.status, 404)
  assert.equal(await getPrisma().inventoryHold.count(), 0)

  await resetDb()
  const { tier } = await createTier({ cap: 30 })
  const limited = fakePayments()
  for (let i = 0; i < 10; i++) {
    const opened = await createMultiTicketCheckout({
      items: [{ ticketTypeId: tier.id, quantity: 1 }],
      name: `Buyer ${i}`,
      email: `rate${i}@example.com`,
      idempotencyKey: `rate-key-${i}-abcd1234`,
      rateSubject: 'shared-checkout-ip',
    }, { payments: limited.payments })
    assert.equal(opened.ok, true)
  }
  const blocked = await createEmbeddedPayment({
    ...draft(11, tier.id, 'rate-key-late-abcd1234'),
    rateSubject: 'shared-checkout-ip',
  }, { payments: limited.payments })
  assert.equal(blocked.ok, false)
  if (!blocked.ok) assert.equal(blocked.status, 429)
})
