import './env'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { buildCapiLeadPayload, sendCapiLead } from '../../lib/meta/capi'
import { isLayloUrl, isLeadEventId, isMetaExcludedPath, leadForPath } from '../../lib/meta/events'

const read = (p: string) => readFileSync(new URL(`../../${p}`, import.meta.url), 'utf8')

test('the pixel is on every ticketing and Laylo page (only checkout return, pass, admin and scan are off)', () => {
  const pages = ['/', '/e/the-valentine-s-experience', '/valentines', '/calendar', '/events', '/live', '/live/austin', '/live/houston',
    '/live/new-orleans', '/live/philadelphia', '/live/sxsw', '/fest', '/offthewall', '/offthewall/events', '/shop', '/closequarterz', '/faq']
  for (const page of pages) assert.equal(isMetaExcludedPath(page), false, `${page} must load the pixel`)
  for (const page of ['/buy/success', '/pass/abc', '/admin', '/scan']) assert.equal(isMetaExcludedPath(page), true)
  const layout = read('app/layout.tsx')
  assert.ok(layout.includes('<SiteAnalytics />') && layout.includes('<MetaLayloClicks />'), 'both are mounted for the whole site')
  assert.ok(read('components/event/PublicEventPage.tsx').includes('<MetaViewContent'), 'event pages send ViewContent')
})

test('Laylo links are recognised, other links are not', () => {
  assert.equal(isLayloUrl('https://laylo.com/lovenrnb_/X16P9f'), true)
  assert.equal(isLayloUrl('https://www.laylo.com/lovenrnb_/m/MzCxxJ'), true)
  assert.equal(isLayloUrl('https://evil-laylo.com/x'), false)
  assert.equal(isLayloUrl('/live/austin'), false)
  assert.equal(isLayloUrl('mailto:eze@lovenrnb.com'), false)
  assert.equal(isLayloUrl(null), false)
})

test('Laylo click Lead: same event id in browser and server, no personal data, none on excluded pages', async () => {
  const lead = leadForPath({ contentName: 'laylo', pathname: '/calendar', uuid: '123e4567-e89b-12d3-a456-426614174000' })
  assert.ok(lead && isLeadEventId(lead.eventId))
  assert.deepEqual(lead!.params, { content_name: 'laylo' })
  assert.equal(leadForPath({ contentName: 'laylo', pathname: '/buy/success', uuid: '123e4567-e89b-12d3-a456-426614174000' }), null)

  process.env.META_CONVERSIONS_API_ACCESS_TOKEN = 'token_for_tests_only'
  const payload = buildCapiLeadPayload({ eventId: lead!.eventId, contentName: 'laylo', path: '/calendar', user: { fbp: 'fb.1.1.1', clientIpAddress: '203.0.113.9', clientUserAgent: 'UA' } })
  const event = (payload.data as Record<string, unknown>[])[0]
  assert.equal(event.event_name, 'Lead')
  assert.equal(event.event_id, lead!.eventId)
  assert.deepEqual(event.custom_data, { content_name: 'laylo' })

  const logs: string[] = []
  const info = console.info
  console.info = (...a: unknown[]) => { logs.push(String(a[0])) }
  try {
    const sent = await sendCapiLead({ eventId: lead!.eventId, contentName: 'laylo', path: '/calendar', user: { clientIpAddress: '203.0.113.9' } },
      { fetchImpl: (async () => new Response(JSON.stringify({ events_received: 1, fbtrace_id: 'T1' }), { status: 200 })) as typeof fetch })
    assert.equal(sent, true)
    assert.ok(logs.join('').includes('capi_lead_sent'))
    assert.ok(!logs.join('').includes('203.0.113.9'))
  } finally {
    console.info = info
  }
  assert.equal(isLeadEventId('purchase_pi_123'), false)
})

test('server events name the live ticketing site and the real pixel', async () => {
  const { buildCapiPurchasePayload, metaSiteOrigin } = await import('../../lib/meta/capi')
  const { pixelId } = await import('../../lib/meta/pixel')
  const before = process.env.NEXT_PUBLIC_SITE_URL
  process.env.NEXT_PUBLIC_SITE_URL = 'https://lovenrnb.com'
  try {
    assert.equal(metaSiteOrigin(), 'https://www.lovenrnb.com')
    const payload = buildCapiPurchasePayload({ paymentIntentId: 'pi_1', eventName: 'X', eventSlug: 'beyonce-v-rihanna', contentIds: ['e1'], value: 1, currency: 'USD', numItems: 1, user: {} })
    assert.equal((payload.data as { event_source_url: string }[])[0].event_source_url, 'https://www.lovenrnb.com/e/beyonce-v-rihanna')
  } finally {
    if (before === undefined) delete process.env.NEXT_PUBLIC_SITE_URL
    else process.env.NEXT_PUBLIC_SITE_URL = before
  }
  const envPixel = process.env.NEXT_PUBLIC_META_PIXEL_ID
  delete process.env.NEXT_PUBLIC_META_PIXEL_ID
  try {
    assert.equal(pixelId(), '2069390263954070')
  } finally {
    if (envPixel !== undefined) process.env.NEXT_PUBLIC_META_PIXEL_ID = envPixel
  }
})
