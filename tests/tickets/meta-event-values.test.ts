import './env'
import assert from 'node:assert/strict'
import test from 'node:test'
import { addToCartFigures } from '../../lib/meta/cart'

test('AddToCart value is the all-in price per purchase, num_items is people admitted', () => {
  assert.deepEqual(addToCartFigures({ priceCents: 2000, bundleSize: 1, admits: 1 }, 1), { valueCents: 2349, admissions: 1 })
  assert.deepEqual(addToCartFigures({ priceCents: 1000, bundleSize: 1, admits: 1 }, 1), { valueCents: 1319, admissions: 1 })
  // two $20 tickets: one quote for both, not double counted
  assert.equal(addToCartFigures({ priceCents: 2000, bundleSize: 1, admits: 1 }, 2).admissions, 2)
  // a $30 2-pack: picking 2 tickets is ONE purchase (old code reported $60 and 2 purchases)
  const pack = addToCartFigures({ priceCents: 3000, bundleSize: 2, admits: 2 }, 2)
  assert.equal(pack.admissions, 2)
  assert.ok(pack.valueCents > 3000 && pack.valueCents < 4000)
  // a free ticket is $0
  assert.deepEqual(addToCartFigures({ priceCents: 0, bundleSize: 1, admits: 1 }, 1), { valueCents: 0, admissions: 1 })
})

test('door sales are not reported to Meta as website purchases', async () => {
  process.env.META_CONVERSIONS_API_ACCESS_TOKEN = 'token_for_tests_only'
  const { sendOrderPurchaseOnce } = await import('../../lib/meta/capi-order')
  let sent = 0
  const send = async () => { sent += 1; return { ok: true as const, eventId: 'x', eventsReceived: 1, fbtraceId: null, attempts: 1 } }
  const out = await sendOrderPurchaseOnce('o1', { amount_total: 2349, payment_intent: 'pi_door', metadata: { source: 'door' } }, { send })
  assert.equal(out, 'skipped')
  assert.equal(sent, 0)
})
