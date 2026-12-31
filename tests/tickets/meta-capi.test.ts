import './env'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { buyerFeeQuote } from '../../lib/tickets/buyer-fee'
import { purchaseAdmissions } from '../../lib/meta/admissions'
import { sendCapiPurchase, type CapiPurchaseParams } from '../../lib/meta/capi'
import { sendOrderPurchaseOnce } from '../../lib/meta/capi-order'
import { purchaseEventId, takePurchaseSlot } from '../../lib/meta/events'
import { loadPurchasePixel } from '../../lib/meta/purchase-pixel'
import { recordOrderAttribution } from '../../lib/tickets/fulfill'
import { UTM_KEYS, decodeUtmCookie, encodeUtmCookie, nextUtmCookie, utmFromMetadata, utmMetadata, utmFromSearch } from '../../lib/attribution/utm'

process.env.META_CONVERSIONS_API_ACCESS_TOKEN = 'token_for_tests_only'

const noBilling = async () => null // no real Stripe calls from tests
const PI = 'pi_3Abc123'
const session = { amount_total: 2349, payment_intent: PI, metadata: { fbp: 'fb.1.1.1' } as Record<string, string> }
const PII = ['buyer@example.com', '5125550142', 'Jordan', 'Rivera', '203.0.113.9']

function withFakeDb(opts: { sentAt?: Date | null } = {}) {
  let sentAt: Date | null = opts.sentAt ?? null
  const calls = { claims: 0, releases: 0, updates: [] as unknown[], raw: [] as unknown[] }
  const order = {
    id: 'o1', email: 'buyer@example.com', phone: null, buyerPhone: '5125550142', buyerFirstName: 'Jordan', buyerLastName: 'Rivera',
    status: 'paid', failureReason: null, totalCents: 2349, stripePaymentIntentId: PI,
    event: { id: 'e1', name: 'Valentines' },
    items: [{ quantity: 1, admits: 2, ticketType: { bundleSize: 2, isTable: false } }],
    tickets: [{ ticketType: { event: { id: 'e1', name: 'Valentines', slug: 'valentines' } } }],
  }
  ;(globalThis as unknown as { ticketPrisma: unknown }).ticketPrisma = {
    order: {
      findUnique: async () => order,
      updateMany: async (args: unknown) => { calls.updates.push(args); return { count: 1 } },
    },
    // claim: UPDATE ... WHERE capi_purchase_sent_at IS NULL  /  release: SET NULL
    $queryRaw: async () => {
      calls.claims += 1
      if (sentAt) return []
      sentAt = new Date()
      return [{ id: 'o1' }]
    },
    $executeRaw: async (query: { sql?: string; strings?: string[] }) => {
      const text = (query.sql ?? (query.strings ?? []).join('?')).toString()
      calls.raw.push(text)
      if (/capi_purchase_sent_at = NULL/.test(text)) { calls.releases += 1; sentAt = null }
      return 1
    },
  }
  return { calls, order, sent: () => sentAt }
}

test('fulfillment twice for one PaymentIntent sends exactly one CAPI Purchase', async () => {
  const db = withFakeDb()
  let sends = 0
  const send = async () => { sends += 1; return { ok: true as const, eventId: purchaseEventId(PI), eventsReceived: 1, fbtraceId: 'A1', attempts: 1 } }
  const first = await sendOrderPurchaseOnce('o1', session, { location: noBilling, send })
  const second = await sendOrderPurchaseOnce('o1', session, { location: noBilling, send })
  // two webhooks racing at the same time
  const [c, d] = await Promise.all([sendOrderPurchaseOnce('o1', session, { location: noBilling, send }), sendOrderPurchaseOnce('o1', session, { location: noBilling, send })])
  assert.equal(first, 'sent')
  assert.equal(second, 'duplicate')
  assert.deepEqual([c, d], ['duplicate', 'duplicate'])
  assert.equal(sends, 1)
  assert.ok(db.sent(), 'capi_purchase_sent_at stays set')
})

test('a Meta failure releases the claim so a webhook retry can send, and never throws', async () => {
  const db = withFakeDb()
  const fail = async () => ({ ok: false as const, skipped: false, attempts: 3 })
  assert.equal(await sendOrderPurchaseOnce('o1', session, { location: noBilling, send: fail }), 'failed')
  assert.equal(db.sent(), null)
  assert.equal(db.calls.releases, 1)
  let sends = 0
  const ok = async () => { sends += 1; return { ok: true as const, eventId: 'x', eventsReceived: 1, fbtraceId: null, attempts: 1 } }
  assert.equal(await sendOrderPurchaseOnce('o1', session, { location: noBilling, send: ok }), 'sent')
  assert.equal(sends, 1)
})

test('server Purchase uses all-in amount_total and admissions for num_items', async () => {
  withFakeDb()
  let seen: CapiPurchaseParams | null = null
  await sendOrderPurchaseOnce('o1', session, { location: noBilling, send: async (p) => { seen = p; return { ok: true, eventId: 'x', eventsReceived: 1, fbtraceId: null, attempts: 1 } } })
  assert.equal(seen!.value, 23.49)
  assert.equal(seen!.numItems, 2)
})

test('CAPI retries up to 3 times, logs one success line with no personal data', async () => {
  const logs: string[] = []
  const origInfo = console.info
  const origError = console.error
  console.info = (...a: unknown[]) => { logs.push(String(a[0])) }
  console.error = (...a: unknown[]) => { logs.push(String(a[0])) }
  try {
    let n = 0
    const fetchImpl = (async () => {
      n += 1
      if (n < 3) return new Response(JSON.stringify({ error: { code: 2, type: 'OAuthException', fbtrace_id: 'T' + n, message: 'buyer@example.com' } }), { status: 500 })
      return new Response(JSON.stringify({ events_received: 1, fbtrace_id: 'ABC123' }), { status: 200 })
    }) as typeof fetch
    const result = await sendCapiPurchase({
      paymentIntentId: PI, eventName: 'Valentines', eventSlug: 'valentines', contentIds: ['e1'], value: 23.49, currency: 'USD', numItems: 2,
      user: { email: 'buyer@example.com', phone: '5125550142', firstName: 'Jordan', lastName: 'Rivera', clientIpAddress: '203.0.113.9', clientUserAgent: 'UA' },
    }, { fetchImpl, sleep: async () => {} })
    assert.equal(result.ok, true)
    assert.equal(n, 3)
    const success = logs.filter((l) => l.includes('capi_purchase_sent'))
    assert.equal(success.length, 1)
    const line = JSON.parse(success[0])
    assert.deepEqual(Object.keys(line).sort(), ['event_id', 'events_received', 'fbtrace_id', 'level', 'msg'])
    assert.equal(line.event_id, `purchase_${PI}`)
    assert.equal(line.events_received, 1)
    assert.equal(line.fbtrace_id, 'ABC123')
    for (const piece of PII) assert.ok(!logs.join('\n').includes(piece), `log leaked ${piece}`)
  } finally {
    console.info = origInfo
    console.error = origError
  }
})

test('CAPI gives up after 3 tries without throwing', async () => {
  const origError = console.error
  console.error = () => {}
  try {
    let n = 0
    const fetchImpl = (async () => { n += 1; throw new Error('down') }) as typeof fetch
    const result = await sendCapiPurchase({
      paymentIntentId: PI, eventName: 'x', eventSlug: 'x', contentIds: ['e'], value: 1, currency: 'USD', numItems: 1, user: {},
    }, { fetchImpl, sleep: async () => {} })
    assert.deepEqual(result, { ok: false, skipped: false, attempts: 3 })
    assert.equal(n, 3)
  } finally {
    console.error = origError
  }
})

test('/buy/success: one browser Purchase, matching eventID, no secrets, once per PaymentIntent', async () => {
  withFakeDb()
  const purchase = await loadPurchasePixel('o1')
  assert.ok(purchase)
  assert.equal(purchase!.eventId, purchaseEventId(PI))
  assert.deepEqual(purchase!.params, {
    content_name: 'Valentines', content_ids: ['e1'], content_type: 'product', contents: [{ id: 'e1', quantity: 2 }], currency: 'USD', value: 23.49, num_items: 2,
  })
  assert.ok(!JSON.stringify(purchase).includes('secret'))
  // once only, even on refresh or after the checkout page already sent it
  const store = new Map<string, string>()
  const storage = { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => { store.set(k, v) } }
  assert.equal(takePurchaseSlot(PI, storage), true)
  assert.equal(takePurchaseSlot(PI, storage), false)
  // the URL is stripped before the pixel script is added
  const src = readFileSync(new URL('../../components/meta/BuySuccessPurchase.tsx', import.meta.url), 'utf8')
  assert.ok(src.indexOf('replaceState') > -1 && src.indexOf('replaceState') < src.indexOf("createElement('script')"))
})

test('browser and server report the same num_items for bundles, tables and singles', () => {
  const twoPack = { quantity: 1, bundleSize: 2, admits: 2, isTable: false }
  assert.equal(purchaseAdmissions([twoPack]), 2)
  assert.equal(purchaseAdmissions([{ quantity: 3, bundleSize: 1, admits: 1 }]), 3)
  assert.equal(purchaseAdmissions([{ quantity: 1, bundleSize: 1, admits: 6, isTable: true }]), 6)
  assert.equal(purchaseAdmissions([twoPack, { quantity: 2, bundleSize: 1, admits: 1 }]), 4)
  // admits snapshot on the order item and the tier's bundle size describe the same pack
  assert.equal(purchaseAdmissions([{ quantity: 2, bundleSize: 1, admits: 2 }]), 4)
})

test('UTM: landing links are saved, last non-empty UTM wins, all 5 fields reach the order', async () => {
  const first = nextUtmCookie('?utm_source=ig&utm_medium=social&utm_campaign=val&utm_content=story&utm_term=love')
  assert.ok(first)
  assert.equal(nextUtmCookie('?foo=bar'), null, 'a visit with no UTM keeps the old cookie')
  const second = nextUtmCookie('?utm_source=tiktok')
  assert.deepEqual(decodeUtmCookie(second), { utm_source: 'tiktok' })
  const utm = decodeUtmCookie(first)
  assert.deepEqual(Object.keys(utm).sort(), [...UTM_KEYS].sort())
  const metadata = utmMetadata(utm)
  assert.deepEqual(utmFromMetadata(metadata), utm)
  assert.equal(encodeUtmCookie(utmFromSearch('?utm_source=' + 'x'.repeat(500))).length < 300, true)

  const db = withFakeDb()
  await recordOrderAttribution('o1', metadata)
  assert.deepEqual((db.calls.updates[0] as { data: unknown }).data, { utmSource: 'ig', utmMedium: 'social', utmCampaign: 'val' })
  assert.equal(db.calls.raw.length, 1)
  assert.match(String(db.calls.raw[0]), /utm_content/)
})

test('prices unchanged: $20 GA = 2349, $10 early bird = 1319', () => {
  assert.equal(buyerFeeQuote(2000, 1).totalCents, 2349)
  assert.equal(buyerFeeQuote(1000, 1).totalCents, 1319)
})
