import './env'
import assert from 'node:assert/strict'
import crypto from 'node:crypto'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { test } from 'node:test'
import { ReadyReturn } from '../../components/tickets/ReadyReturn'
import { TicketPassCard } from '../../components/tickets/TicketPassCard'
import { ReturnScreen } from '../../components/tickets/ReturnStates'
import { createEmbeddedPayment } from '../../lib/tickets/embedded-payment'
import { completeFreePromoOrder } from '../../lib/tickets/free-order'
import { getPrisma } from '../../lib/tickets/db'
import { processTicketWebhook } from '../../lib/tickets/webhook'
import { freeOrderClientSecret } from '../../lib/tickets/return-access'
import { screenForReturn, TICKET_RETURN_POLL_DEADLINE_MS } from '../../lib/tickets/return-path'
import {
  loadReturnTickets,
  resolveTicketReturn,
  returnStatusResult,
  type ReturnResolution,
} from '../../lib/tickets/return-order'
import { capturingSender, createTier, fakePayments, resetDb, serial } from './helpers'

test('a pass card shows the event, the date, the QR, and the wallet links', () => {
  const html = renderToStaticMarkup(createElement(TicketPassCard, {
    eventName: 'Friday Night',
    dateLabel: 'Fri, Dec 11, 2026',
    venueName: 'The Hall',
    holderName: 'Ada Lovelace',
    ticketTypeName: 'GA',
    orderNumber: 'LNR-1',
    qrSvg: '<svg viewBox="0 0 10 10"></svg>',
    walletUrl: 'https://pay.google.com/gp/v/save/example',
  }))
  assert.match(html, /Friday Night/)
  assert.match(html, /Fri, Dec 11, 2026/)
  assert.match(html, /GA/)
  assert.match(html, /<svg/)
  assert.match(html, /Add to Google Wallet/)
  assert.match(html, /Apple Wallet coming soon/)
  assert.doesNotMatch(html, />Doors</)
})

test('polling lasts about 30 seconds, then the confirming message is the fallback', () => {
  assert.equal(screenForReturn('processing', 0), 'polling')
  assert.equal(screenForReturn('processing', TICKET_RETURN_POLL_DEADLINE_MS - 1), 'polling')
  assert.equal(screenForReturn('processing', TICKET_RETURN_POLL_DEADLINE_MS), 'confirming')
  const waiting = renderToStaticMarkup(createElement(ReturnScreen, { phase: 'polling' }))
  assert.match(waiting, /Getting your tickets\.\.\./)
  assert.doesNotMatch(waiting, /Refresh this page in a moment/)
  const fallback = renderToStaticMarkup(createElement(ReturnScreen, { phase: 'confirming' }))
  assert.match(fallback, /Confirming/)
  assert.match(fallback, /Refresh this page in a moment, or check the email you used at checkout/)
  assert.doesNotMatch(fallback, /Getting your tickets/)
})

function buyer(tierId: string, email: string) {
  return {
    items: [{ ticketTypeId: tierId, quantity: 1 }],
    firstName: 'Ada',
    lastName: 'Lovelace',
    email,
    phone: '555-0100',
    gender: 'FEMALE',
    idempotencyKey: `return-${crypto.randomUUID()}`,
    rateSubject: `return-ip-${crypto.randomUUID()}`,
  }
}

function renderResolution(result: ReturnResolution) {
  if (result.state === 'processing') {
    return renderToStaticMarkup(createElement(ReturnScreen, { phase: screenForReturn('processing', 0) }))
  }
  if (result.state === 'unauthorized') {
    return renderToStaticMarkup(createElement(ReturnScreen, { phase: 'unauthorized' }))
  }
  if (result.state === 'confirming') {
    return renderToStaticMarkup(createElement(ReturnScreen, { phase: 'confirming' }))
  }
  return ''
}

serial('a succeeded PaymentIntent with no order yet issues tickets once, and the webhook does not duplicate them', async () => {
  await resetDb()
  const { event, tier } = await createTier({ priceCents: 2000, cap: 5 })
  const promo = await getPrisma().promoCode.create({
    data: { eventId: event.id, code: 'TEST', discountType: 'fixed', discountValue: 300 },
  })
  const payments = fakePayments()
  const mail = capturingSender()
  const created = await createEmbeddedPayment({
    ...buyer(tier.id, 'return@example.com'),
    promoCodeId: promo.id,
  }, { payments: payments.payments })
  assert.equal(created.ok, true)
  if (!created.ok) return
  assert.equal(await getPrisma().order.count(), 0)
  payments.setIntentStatus(created.paymentIntentId, 'succeeded')

  const deps = { payments: payments.payments, sender: mail.sender }
  const first = await resolveTicketReturn({
    paymentIntentId: created.paymentIntentId,
    clientSecret: created.clientSecret,
  }, deps)
  const second = await resolveTicketReturn({
    paymentIntentId: created.paymentIntentId,
    clientSecret: created.clientSecret,
  }, deps)
  assert.equal(first.state, 'ready')
  assert.equal(second.state, 'ready')
  if (first.state !== 'ready' || second.state !== 'ready') return
  assert.equal(first.orderId, second.orderId)

  await processTicketWebhook({
    id: `evt_return_${crypto.randomUUID()}`,
    type: 'payment_intent.succeeded',
    paymentIntent: {
      id: created.paymentIntentId,
      status: 'succeeded',
      amount: created.amountCents,
      currency: 'usd',
      metadata: payments.createdIntents[0].metadata,
    },
  }, deps)

  assert.equal(await getPrisma().order.count(), 1)
  assert.equal(await getPrisma().ticket.count(), 1)
  assert.equal(mail.sent.length, 1)
  assert.equal((await getPrisma().promoCode.findUniqueOrThrow({ where: { id: promo.id } })).usedCount, 1)
  const order = await getPrisma().order.findFirstOrThrow()
  assert.equal(order.stripePaymentIntentId, created.paymentIntentId)
  assert.equal(order.promoCodeId, promo.id)
  assert.equal(order.totalCents, created.amountCents)

  const view = await loadReturnTickets(first.orderId)
  assert.ok(view)
  if (!view) return
  assert.equal(view.eventName, 'SAMPLE EVENT - not real')
  assert.match(view.summaryDate, /2099/)
  assert.equal(view.tickets.length, 1)
  assert.equal(view.tickets[0].ticketTypeName, 'Sample GA')
  assert.match(view.tickets[0].qrSvg ?? '', /<svg/)
  const html = renderToStaticMarkup(createElement(TicketPassCard, view.tickets[0]))
  assert.match(html, /SAMPLE EVENT - not real/)
  assert.match(html, /Sample GA/)
  assert.match(html, /<svg/)
  assert.match(html, /2099/)
  assert.match(html, /Apple Wallet coming soon/)
  assert.doesNotMatch(html, />Doors</)
  const page = renderToStaticMarkup(createElement(ReadyReturn, { view, signedIn: false }))
  assert.match(page, /You&#x27;re in|You're in/)
  assert.match(page, /Confirmation sent to return@example.com/)
  assert.doesNotMatch(page, /Order [^<]+ · Confirmation/)
  assert.match(page, new RegExp(`Order ${view.publicNumber}`))
  assert.doesNotMatch(page, />Doors</)
  assert.deepEqual(await returnStatusResult({
    paymentIntentId: created.paymentIntentId,
    clientSecret: created.clientSecret,
  }, deps), { httpStatus: 200, body: { status: 'ready' } })
})

serial('a processing PaymentIntent renders the polling state and does not issue tickets', async () => {
  await resetDb()
  const { tier } = await createTier({ priceCents: 2500, cap: 5 })
  const payments = fakePayments()
  const mail = capturingSender()
  const created = await createEmbeddedPayment(buyer(tier.id, 'processing@example.com'), { payments: payments.payments })
  assert.equal(created.ok, true)
  if (!created.ok) return
  payments.setIntentStatus(created.paymentIntentId, 'processing')
  const deps = { payments: payments.payments, sender: mail.sender }
  const result = await resolveTicketReturn({
    paymentIntentId: created.paymentIntentId,
    clientSecret: created.clientSecret,
  }, deps)
  assert.equal(result.state, 'processing')
  assert.equal(await getPrisma().order.count(), 0)
  assert.equal(await getPrisma().ticket.count(), 0)
  assert.equal(mail.sent.length, 0)
  const html = renderResolution(result)
  assert.match(html, /Getting your tickets\.\.\./)
  assert.doesNotMatch(html, /Refresh this page in a moment/)
  assert.doesNotMatch(html, /<svg/)
  const status = await returnStatusResult({
    paymentIntentId: created.paymentIntentId,
    clientSecret: created.clientSecret,
  }, deps)
  assert.deepEqual(status, { httpStatus: 200, body: { status: 'processing' } })
  assert.equal(JSON.stringify(status).includes('qr'), false)
})

serial('tickets stay hidden without the PaymentIntent client secret, and an order id is not enough', async () => {
  await resetDb()
  const { tier } = await createTier({ priceCents: 2500, cap: 5 })
  const payments = fakePayments()
  const mail = capturingSender()
  const created = await createEmbeddedPayment({
    ...buyer(tier.id, 'secret@example.com'),
    clerkUserId: 'user_ada1234567',
  }, { payments: payments.payments })
  assert.equal(created.ok, true)
  if (!created.ok) return
  payments.setIntentStatus(created.paymentIntentId, 'succeeded')
  const deps = { payments: payments.payments, sender: mail.sender }
  const denied = await resolveTicketReturn({
    paymentIntentId: created.paymentIntentId,
    clientSecret: 'pi_test_wrong_secret',
  }, deps)
  assert.equal(denied.state, 'unauthorized')
  assert.equal('orderId' in denied, false)
  const missing = await resolveTicketReturn({
    paymentIntentId: created.paymentIntentId,
  }, deps)
  assert.equal(missing.state, 'unauthorized')
  const status = await returnStatusResult({
    paymentIntentId: created.paymentIntentId,
    clientSecret: 'pi_test_wrong_secret',
  }, deps)
  assert.deepEqual(status, { httpStatus: 401, body: { status: 'unauthorized' } })
  const html = renderResolution(denied)
  assert.match(html, /Can&#x27;t show these tickets|Can't show these tickets/)
  assert.doesNotMatch(html, /<svg/)
  assert.doesNotMatch(html, /Sample GA/)
  assert.doesNotMatch(html, /SAMPLE EVENT/)

  const order = await getPrisma().order.findFirstOrThrow()
  const byOrderId = await resolveTicketReturn({
    paymentIntentId: order.id,
    clientSecret: created.clientSecret,
  }, deps)
  assert.notEqual(byOrderId.state, 'ready')
  assert.equal('orderId' in byOrderId, false)

  const stranger = await resolveTicketReturn({
    paymentIntentId: created.paymentIntentId,
    clientSecret: created.clientSecret,
  }, { ...deps, viewer: { clerkUserId: 'user_otherperson', customerId: null } })
  assert.equal(stranger.state, 'ready')
  const otherSecret = await resolveTicketReturn({
    paymentIntentId: created.paymentIntentId,
  }, { ...deps, viewer: { clerkUserId: 'user_otherperson', customerId: null } })
  assert.equal(otherSecret.state, 'unauthorized')
  const owner = await resolveTicketReturn({
    paymentIntentId: created.paymentIntentId,
  }, { ...deps, viewer: { clerkUserId: 'user_ada1234567', customerId: null } })
  assert.equal(owner.state, 'ready')
  assert.equal(await getPrisma().order.count(), 1)
  assert.equal(await getPrisma().ticket.count(), 1)
  assert.equal(mail.sent.length, 1)
})

serial('a free promo order opens the same ticket view immediately', async () => {
  await resetDb()
  const { event, tier } = await createTier({ priceCents: 1000, cap: 5 })
  const promo = await getPrisma().promoCode.create({
    data: { eventId: event.id, code: 'FREEBIRD', discountType: 'percent', discountValue: 100 },
  })
  const payments = fakePayments()
  const mail = capturingSender()
  let retrieves = 0
  const original = payments.payments.retrievePaymentIntent.bind(payments.payments)
  payments.payments.retrievePaymentIntent = async (id) => {
    retrieves += 1
    return original(id)
  }
  const created = await completeFreePromoOrder({
    ...buyer(tier.id, 'free-return@example.com'),
    promoCodeId: promo.id,
  }, { payments: payments.payments, sender: mail.sender })
  assert.equal(created.ok, true)
  if (!created.ok) return
  const secret = freeOrderClientSecret(created.paymentIntentId)
  const deps = { payments: payments.payments, sender: mail.sender }
  const ready = await resolveTicketReturn({
    paymentIntentId: created.paymentIntentId,
    clientSecret: secret,
  }, deps)
  assert.equal(ready.state, 'ready')
  if (ready.state !== 'ready') return
  assert.equal(retrieves, 0)
  const denied = await resolveTicketReturn({
    paymentIntentId: created.paymentIntentId,
  }, deps)
  assert.equal(denied.state, 'unauthorized')
  const view = await loadReturnTickets(ready.orderId)
  assert.ok(view)
  if (!view) return
  assert.equal(view.eventName, event.name)
  assert.equal(view.tickets[0]?.ticketTypeName, 'Sample GA')
  assert.match(view.tickets[0]?.qrSvg ?? '', /<svg/)
  assert.match(view.summaryDate, /2099/)
  const html = renderToStaticMarkup(createElement(TicketPassCard, view.tickets[0]))
  assert.match(html, /Sample GA/)
  assert.match(html, /<svg/)
  assert.doesNotMatch(html, />Doors</)
  assert.equal((await getPrisma().promoCode.findUniqueOrThrow({ where: { id: promo.id } })).usedCount, 1)
  assert.equal(mail.sent.length, 1)
})
