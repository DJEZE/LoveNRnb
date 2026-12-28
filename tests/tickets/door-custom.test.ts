import './env'
import assert from 'node:assert/strict'
import crypto from 'node:crypto'
import { test } from 'node:test'
import type Stripe from 'stripe'
import { buyerFeeQuote } from '../../lib/tickets/buyer-fee'
import { getPrisma } from '../../lib/tickets/db'
import { CUSTOM_DOOR_NAME, customDoorTicketTypeId, parseCustomDoorSale } from '../../lib/tickets/door-custom'
import { createCustomDoorPaymentIntent, createDoorPaymentIntent } from '../../lib/tickets/door-payment'
import { sendDoorReceipt } from '../../lib/tickets/door-receipt'
import { getTicketStripe } from '../../lib/tickets/payments'
import { publicVisible } from '../../lib/tickets/visibility'
import { processTicketWebhook } from '../../lib/tickets/webhook'
import { doorReport } from '../../lib/staff/door-report'
import { customAmountProblem, doorPriceLabel, parseDollars } from '../../mobile/src/lib/custom-ticket'
import { capturingSender, createTier, fakePayments, resetDb, serial } from './helpers'

/** Stands in for Stripe: same idempotency key, same payment. */
function stubStripe() {
  const byKey = new Map<string, { id: string; client_secret: string; amount: number; params: Stripe.PaymentIntentCreateParams }>()
  getTicketStripe().paymentIntents.create = (async (params: Stripe.PaymentIntentCreateParams, opts: { idempotencyKey: string }) => {
    const found = byKey.get(opts.idempotencyKey)
    if (found) return found
    const id = `pi_${crypto.randomUUID().replace(/-/g, '')}`
    const made = { id, client_secret: `${id}_secret`, amount: params.amount, params }
    byKey.set(opts.idempotencyKey, made)
    return made
  }) as never
  return byKey
}

const staff = { staffId: 'staff-1', staffEmail: 'staff@x.com' }
const key = () => `sale-${crypto.randomUUID()}`

async function pay(intent: { id: string; amount: number; params: Stripe.PaymentIntentCreateParams }, sender = capturingSender().sender, eventId = `evt_${crypto.randomUUID()}`) {
  return processTicketWebhook({
    id: eventId,
    type: 'payment_intent.succeeded',
    paymentIntent: { id: intent.id, status: 'succeeded', amount: intent.amount, currency: 'usd', metadata: intent.params.metadata as Record<string, string> },
  }, { payments: fakePayments().payments, sender })
}

test('custom amounts: limits, whole cents, and the default label', () => {
  assert.deepEqual(parseCustomDoorSale({ amountCents: 2500 }), { ok: true, value: { amountCents: 2500, label: CUSTOM_DOOR_NAME } })
  assert.deepEqual(parseCustomDoorSale({ amountCents: 100, note: '  VIP   upgrade ' }), { ok: true, value: { amountCents: 100, label: 'VIP upgrade' } })
  for (const amountCents of [99, 0, -500, 25.5, NaN, '2500', null, 500_001]) assert.equal(parseCustomDoorSale({ amountCents }).ok, false)
  assert.equal(parseCustomDoorSale({ amountCents: 2500, note: 'x'.repeat(61) }).ok, false)
  assert.equal(parseCustomDoorSale(null).ok, false)
})

test('app: typed dollars become exact cents, and packs say their size', () => {
  assert.equal(parseDollars('25'), 2500)
  assert.equal(parseDollars('$25.00'), 2500)
  assert.equal(parseDollars('1,250.5'), 125050)
  assert.equal(parseDollars('19.99'), 1999)
  assert.equal(parseDollars('25.'), 2500)
  for (const bad of ['', '.', 'abc', '25.001', '-5', '2,5', '1.2.3']) assert.equal(parseDollars(bad), null)
  assert.equal(customAmountProblem(100), null)
  assert.match(customAmountProblem(99) ?? '', /\$1\.00/)
  assert.equal(doorPriceLabel({ size: 2, allInLabel: '$13.70' }), '2-pack · $13.70')
  assert.equal(doorPriceLabel({ size: 1, allInLabel: '$23.49' }), '$23.49')
})

serial('a 2-pack at the door: one purchase is charged like the website and issues two checked-in tickets', async () => {
  await resetDb()
  const intents = stubStripe()
  const { event, tier } = await createTier({ cap: 10, admits: 2, priceCents: 800, maxPerOrder: 4 })
  await getPrisma().ticketType.update({ where: { id: tier.id }, data: { bundleSize: 2, name: 'LADIES BOGO' } })
  const res = await createDoorPaymentIntent({ eventId: event.id, items: [{ ticketTypeId: tier.id, quantity: 1 }], email: null, phone: null, idempotencyKey: key(), ...staff })
  assert.ok(res.ok)
  assert.equal(res.value.amountCents, buyerFeeQuote(800, 2).totalCents)
  const intent = [...intents.values()][0]
  assert.deepEqual(intent.params.allowed_payment_method_types, ['card_present'])
  await pay(intent)
  await pay(intent)
  const orders = await getPrisma().order.findMany({ include: { tickets: true } })
  assert.equal(orders.length, 1)
  assert.deepEqual(orders[0].tickets.map((t) => t.status), ['checked_in', 'checked_in'])
  assert.equal((await getPrisma().ticketType.findUniqueOrThrow({ where: { id: tier.id } })).soldCount, 2)
})

serial('a custom door sale is charged exactly as typed and recorded once, without touching real tickets', async () => {
  await resetDb()
  const intents = stubStripe()
  const { event, tier } = await createTier({ cap: 5 })
  const sale = { eventId: event.id, custom: { amountCents: 2500, note: 'VIP upgrade' }, email: 'Guest@Example.com', phone: null, idempotencyKey: key(), ...staff }
  const res = await createCustomDoorPaymentIntent(sale)
  assert.ok(res.ok)
  assert.equal(res.value.amountCents, 2500)
  assert.equal(res.value.feeCents, 0)
  const again = await createCustomDoorPaymentIntent(sale)
  assert.ok(again.ok && again.value.paymentIntentId === res.value.paymentIntentId, 'double tap reuses the payment')
  const intent = [...intents.values()][0]
  assert.equal(intent.params.metadata?.source, 'door')
  assert.deepEqual(intent.params.allowed_payment_method_types, ['card_present'])

  const mail = capturingSender()
  await Promise.all([pay(intent, mail.sender), pay(intent, mail.sender)])
  await pay(intent, mail.sender)
  const orders = await getPrisma().order.findMany({ include: { tickets: true, items: true } })
  assert.equal(orders.length, 1)
  const [order] = orders
  assert.equal(order.eventId, event.id)
  assert.equal(order.name, 'Door Guest (VIP upgrade)')
  assert.equal(order.email, 'guest@example.com')
  assert.deepEqual([order.status, order.faceCents, order.buyerFeeCents, order.taxCents, order.totalCents], ['paid', 2500, 0, 0, 2500])
  assert.equal(order.items[0].lineTotalCents, 2500)
  assert.deepEqual(order.tickets.map((t) => t.status), ['checked_in'])
  assert.equal(mail.sent.length, 1)
  assert.match(mail.sent[0].html, /\$25\.00/)

  assert.equal((await getPrisma().ticketType.findUniqueOrThrow({ where: { id: tier.id } })).soldCount, 0)
  assert.equal(publicVisible('door'), false)
  const buy = await createDoorPaymentIntent({ eventId: event.id, items: [{ ticketTypeId: customDoorTicketTypeId(event.id), quantity: 1 }], email: null, phone: null, idempotencyKey: key(), ...staff })
  assert.equal(buy.ok, false, 'the custom type can never be bought as a ticket')
  const report = await doorReport(event.id)
  assert.deepEqual(report.door, { orders: 1, tickets: 1, revenueCents: 2500 })
  assert.equal(report.staff[0].email, 'staff@x.com')
})

serial('custom sales with no email send nothing, share one hidden type, and refund like any order', async () => {
  await resetDb()
  const intents = stubStripe()
  const { event } = await createTier()
  const mail = capturingSender()
  for (const amountCents of [100, 4000]) {
    assert.ok((await createCustomDoorPaymentIntent({ eventId: event.id, custom: { amountCents }, email: null, phone: null, idempotencyKey: key(), ...staff })).ok)
  }
  const made = [...intents.values()]
  await Promise.all(made.map((i) => pay(i, mail.sender)))
  assert.equal(mail.sent.length, 0)
  const type = await getPrisma().ticketType.findUniqueOrThrow({ where: { id: customDoorTicketTypeId(event.id) } })
  assert.deepEqual([type.name, type.kind, type.isActive, type.visibility, type.soldCount, type.inventoryCap], [CUSTOM_DOOR_NAME, 'door', false, 'hidden', 2, 2])
  assert.equal((await doorReport(event.id)).door.revenueCents, 4100)

  await processTicketWebhook({
    id: 'evt_refund', type: 'charge.refunded',
    charge: { id: 'ch_1', amount: 4000, amount_refunded: 4000, payment_intent: made[1].id, refunds: [{ id: 're_1', amount: 4000, status: 'succeeded' }] },
  }, { payments: fakePayments().payments, sender: mail.sender })
  const refunded = await getPrisma().order.findUniqueOrThrow({ where: { stripePaymentIntentId: made[1].id }, include: { tickets: true } })
  assert.equal(refunded.status, 'refunded')
  assert.equal(refunded.tickets[0].status, 'refunded')
})

serial('custom sales are refused for a draft or missing event, a bad amount, or a bad email', async () => {
  await resetDb()
  const intents = stubStripe()
  const { event } = await createTier({ status: 'draft' })
  const base = { eventId: event.id, custom: { amountCents: 2500 }, email: null, phone: null, idempotencyKey: key(), ...staff }
  const status = async (over: object) => { const r = await createCustomDoorPaymentIntent({ ...base, ...over }); return r.ok ? 200 : r.status }
  assert.equal(await status({}), 409)
  assert.equal(await status({ eventId: 'nope' }), 404)
  assert.equal(await status({ custom: { amountCents: 99 } }), 400)
  assert.equal(await status({ email: 'nope' }), 400)
  assert.equal(intents.size, 0)
})

serial('a payment whose amount does not match is not recorded', async () => {
  await resetDb()
  const intents = stubStripe()
  const { event } = await createTier()
  await createCustomDoorPaymentIntent({ eventId: event.id, custom: { amountCents: 2500 }, email: null, phone: null, idempotencyKey: key(), ...staff })
  await assert.rejects(pay({ ...[...intents.values()][0], amount: 100 }), /does not match/)
  assert.equal(await getPrisma().order.count(), 0)
})

test('the receipt says what a custom sale was for', async () => {
  const sent: { text: string }[] = []
  const metadata = { source: 'door', door_custom: '1', custom_label: 'VIP upgrade', staff_email: 'staff@x.com', event_id: 'e1' }
  const res = await sendDoorReceipt({ paymentIntentId: 'pi_1', email: 'g@example.com', status: 'approved', staffEmail: 'staff@x.com', isAdmin: false }, {
    loadIntent: async () => ({ id: 'pi_1', status: 'succeeded', amount: 2500, brand: 'visa', last4: '4242', metadata }),
    eventName: async () => 'Night', sender: async (m) => { sent.push(m); return {} },
  })
  assert.deepEqual(res, { ok: true })
  assert.match(sent[0].text, /For: VIP upgrade/)
  assert.match(sent[0].text, /\$25\.00/)
})
