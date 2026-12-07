import assert from 'node:assert/strict'
import { test } from 'node:test'
import {
  browserPurchase,
  centsToDollars,
  isMetaExcludedPath,
  metaMatchMetadata,
  normalizeEmail,
  normalizePhone,
  purchaseEventId,
  shouldSendPageView,
  shouldTrackPurchase,
} from '../../lib/meta/events'
import {
  buildCapiPurchasePayload,
  hashNormalizedEmail,
  hashNormalizedPhone,
  sendCapiPurchase,
} from '../../lib/meta/capi'

const EMAIL_HASH = 'b5fc85e55755f9e0d030a10ab4429b6b2944855f9a0d60077fe832becbc41d72'
const PHONE_HASH = 'e323ec626319ca94ee8bff2e4c87cf613be6ea19919ed1364124e16807ab3176'

test('purchase event id is deterministic and shared by the browser and the server', () => {
  assert.equal(purchaseEventId('pi_3Qa'), 'purchase_pi_3Qa')
  assert.equal(purchaseEventId('  pi_3Qa  '), 'purchase_pi_3Qa')
  const browser = browserPurchase({
    status: 'succeeded',
    paymentIntentId: 'pi_3Qa',
    totalCents: 2297,
    contentName: 'General Admission',
    contentId: 'evt_ga',
    numItems: 1,
  })
  assert.ok(browser)
  const server = buildCapiPurchasePayload({
    paymentIntentId: 'pi_3Qa',
    eventName: 'General Admission',
    eventSlug: 'ga',
    contentIds: ['evt_ga'],
    value: 22.97,
    currency: 'usd',
    numItems: 1,
    user: { email: 'Ada@Example.com', phone: '(650) 555-1212' },
    eventTime: 1_700_000_000,
  })
  const data = server.data as { event_id: string }[]
  assert.equal(browser.eventId, data[0].event_id)
  assert.equal(data[0].event_id, 'purchase_pi_3Qa')
})

test('Purchase is tracked only after payment succeeds', () => {
  assert.equal(shouldTrackPurchase('succeeded'), true)
  for (const status of ['processing', 'requires_payment_method', 'requires_action', 'requires_confirmation', 'canceled', '', null, undefined]) {
    assert.equal(shouldTrackPurchase(status), false, String(status))
    assert.equal(browserPurchase({
      status,
      paymentIntentId: 'pi_3Qa',
      totalCents: 2297,
      contentName: 'General Admission',
      contentId: 'evt_ga',
      numItems: 2,
    }), null, String(status))
  }
  const paid = browserPurchase({
    status: 'succeeded',
    paymentIntentId: 'pi_3Qa',
    totalCents: 2297,
    contentName: 'General Admission',
    contentId: 'evt_ga',
    numItems: 2,
  })
  assert.deepEqual(paid, {
    eventId: 'purchase_pi_3Qa',
    params: {
      content_name: 'General Admission',
      content_ids: ['evt_ga'],
      content_type: 'product',
      currency: 'USD',
      value: 22.97,
      num_items: 2,
    },
  })
  assert.equal(centsToDollars(2297), 22.97)
  const serialized = JSON.stringify(paid)
  assert.equal(serialized.includes('@'), false)
  assert.equal(serialized.includes('phone'), false)
  assert.equal(browserPurchase({
    status: 'succeeded',
    paymentIntentId: '   ',
    totalCents: 2297,
    contentName: 'General Admission',
    contentId: 'evt_ga',
    numItems: 1,
  }), null)
})

test('email and phone are normalized before SHA-256', () => {
  assert.equal(normalizeEmail('  Ada@Example.com '), 'ada@example.com')
  assert.equal(hashNormalizedEmail('  Ada@Example.com '), EMAIL_HASH)
  assert.equal(hashNormalizedEmail('   '), null)
  assert.equal(hashNormalizedEmail(null), null)

  assert.equal(normalizePhone('(650) 555-1212'), '16505551212')
  assert.equal(normalizePhone('+1 (650) 555-1212'), '16505551212')
  assert.equal(normalizePhone('06505551212'), '16505551212')
  assert.equal(normalizePhone('+44 7700 900123'), '447700900123')
  assert.equal(hashNormalizedPhone('(650) 555-1212'), PHONE_HASH)
  assert.equal(hashNormalizedPhone('no digits'), null)
})

test('CAPI payload hashes contact details and keeps click metadata', () => {
  const payload = buildCapiPurchasePayload({
    paymentIntentId: 'pi_3Qa',
    eventName: 'LoveNRnB',
    eventSlug: 'lovenrnb',
    contentIds: ['evt_1'],
    value: 22.97,
    currency: 'usd',
    numItems: 1,
    user: {
      email: 'Ada@Example.com',
      phone: '(650) 555-1212',
      clientIpAddress: '203.0.113.8',
      clientUserAgent: 'Mozilla/5.0',
      fbp: 'fb.1.1596403881668.1116446470',
      fbc: 'fb.1.1554763741205.AbCdEf',
    },
    eventTime: 1_700_000_000,
  })
  const raw = JSON.stringify(payload)
  assert.equal(raw.includes('Ada@Example.com'), false)
  assert.equal(raw.includes('650'), false)
  const event = (payload.data as { user_data: Record<string, string>; custom_data: { currency: string; value: number }; event_id: string }[])[0]
  assert.equal(event.user_data.em, EMAIL_HASH)
  assert.equal(event.user_data.ph, PHONE_HASH)
  assert.equal(event.user_data.client_ip_address, '203.0.113.8')
  assert.equal(event.user_data.client_user_agent, 'Mozilla/5.0')
  assert.equal(event.user_data.fbp, 'fb.1.1596403881668.1116446470')
  assert.equal(event.user_data.fbc, 'fb.1.1554763741205.AbCdEf')
  assert.equal(event.custom_data.currency, 'USD')
  assert.equal(event.custom_data.value, 22.97)
  assert.equal(event.event_id, purchaseEventId('pi_3Qa'))
})

test('CAPI is skipped when the access token is missing and does not throw when the request fails', async () => {
  const previousToken = process.env.META_CONVERSIONS_API_ACCESS_TOKEN
  const previousPixel = process.env.NEXT_PUBLIC_META_PIXEL_ID
  delete process.env.META_CONVERSIONS_API_ACCESS_TOKEN
  process.env.NEXT_PUBLIC_META_PIXEL_ID = '2069390263954070'
  let calls = 0
  const original = globalThis.fetch
  globalThis.fetch = async () => {
    calls += 1
    return new Response('nope', { status: 500 })
  }
  const params = {
    paymentIntentId: 'pi_3Qa',
    eventName: 'LoveNRnB',
    eventSlug: 'lovenrnb',
    contentIds: ['evt_1'],
    value: 22.97,
    currency: 'USD',
    numItems: 1,
    user: { email: 'ada@example.com', phone: '6505551212' },
  }
  try {
    await sendCapiPurchase(params)
    assert.equal(calls, 0)

    process.env.META_CONVERSIONS_API_ACCESS_TOKEN = 'test-token'
    await sendCapiPurchase(params)
    assert.equal(calls, 1)

    globalThis.fetch = async () => {
      throw new Error('network down')
    }
    await sendCapiPurchase(params)
  } finally {
    globalThis.fetch = original
    if (previousToken === undefined) delete process.env.META_CONVERSIONS_API_ACCESS_TOKEN
    else process.env.META_CONVERSIONS_API_ACCESS_TOKEN = previousToken
    if (previousPixel === undefined) delete process.env.NEXT_PUBLIC_META_PIXEL_ID
    else process.env.NEXT_PUBLIC_META_PIXEL_ID = previousPixel
  }
})

test('admin and scan routes do not send a PageView, and the first path is not sent twice', () => {
  assert.equal(isMetaExcludedPath('/admin'), true)
  assert.equal(isMetaExcludedPath('/admin/events'), true)
  assert.equal(isMetaExcludedPath('/scan'), true)
  assert.equal(isMetaExcludedPath('/scan/door'), true)
  assert.equal(isMetaExcludedPath('/e/lovenrnb'), false)
  assert.equal(isMetaExcludedPath('/'), false)
  assert.equal(shouldSendPageView({ pathname: '/admin', lastSentPath: null, pixelReady: true }), false)
  assert.equal(shouldSendPageView({ pathname: '/scan/door', lastSentPath: null, pixelReady: true }), false)
  assert.equal(shouldSendPageView({ pathname: '/', lastSentPath: null, pixelReady: false }), false)
  assert.equal(shouldSendPageView({ pathname: '/', lastSentPath: null, pixelReady: true }), true)
  assert.equal(shouldSendPageView({ pathname: '/', lastSentPath: '/', pixelReady: true }), false)
  assert.equal(shouldSendPageView({ pathname: '/events', lastSentPath: '/', pixelReady: true }), true)
})

test('PaymentIntent metadata keeps fbp, fbc, ip, and user agent only when they are safe', () => {
  assert.deepEqual(metaMatchMetadata({
    fbp: 'fb.1.1596403881668.1116446470',
    fbc: 'fb.1.1554763741205.AbCdEf',
    clientIp: '203.0.113.8',
    clientUserAgent: 'Mozilla/5.0',
  }), {
    fbp: 'fb.1.1596403881668.1116446470',
    fbc: 'fb.1.1554763741205.AbCdEf',
    client_ip: '203.0.113.8',
    client_ua: 'Mozilla/5.0',
  })
  assert.deepEqual(metaMatchMetadata({
    fbp: 'not-a-cookie',
    fbc: 'fb.1.bad cookie',
    clientIp: 'unknown',
    clientUserAgent: '  ',
  }), {})
})
