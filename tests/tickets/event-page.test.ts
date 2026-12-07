import assert from 'node:assert/strict'
import test from 'node:test'
import { buyerFeeQuote } from '../../lib/tickets/buyer-fee'
import { eventHeroImages } from '../../lib/tickets/event-images'
import { publicEventUrl } from '../../lib/tickets/public-url'
import { allInBreakdown, lowestAllIn } from '../../lib/tickets/money'
import { buyOffer, publicFromCents } from '../../lib/tickets/offer'
import { buildEventIcs } from '../../lib/tickets/ics'
import { publicAddress } from '../../lib/tickets/event-display'

const sampleTiers = [
  { priceCents: 1000, currency: 'usd', onSale: false, selectable: 0, visibility: 'public', reason: 'Sold out', requiresAccessCode: false },
  { priceCents: 7500, currency: 'usd', onSale: true, selectable: 4, visibility: 'public', reason: null, requiresAccessCode: false },
  { priceCents: 2500, currency: 'usd', onSale: true, selectable: 6, visibility: 'public', reason: null, requiresAccessCode: false },
  { priceCents: 500, currency: 'usd', onSale: true, selectable: 2, visibility: 'access_code', reason: null, requiresAccessCode: true },
]

test('the public link uses NEXT_PUBLIC_SITE_URL, then the browser origin', () => {
  const previous = process.env.NEXT_PUBLIC_SITE_URL
  process.env.NEXT_PUBLIC_SITE_URL = 'https://www.lovenrnb.com'
  assert.equal(publicEventUrl('friday-night', 'http://localhost:3000'), 'https://www.lovenrnb.com/e/friday-night')
  process.env.NEXT_PUBLIC_SITE_URL = 'https://www.lovenrnb.com/'
  assert.equal(publicEventUrl('friday-night', 'http://localhost:3000'), 'https://www.lovenrnb.com/e/friday-night')
  process.env.NEXT_PUBLIC_SITE_URL = ''
  assert.equal(publicEventUrl('friday-night', 'http://localhost:3000'), 'http://localhost:3000/e/friday-night')
  process.env.NEXT_PUBLIC_SITE_URL = 'not a url'
  assert.equal(publicEventUrl('friday-night', 'http://localhost:3000'), 'http://localhost:3000/e/friday-night')
  if (previous === undefined) delete process.env.NEXT_PUBLIC_SITE_URL
  else process.env.NEXT_PUBLIC_SITE_URL = previous
})

test('the from price is one ticket of the cheapest public tier, plus the service fee', () => {
  const from = lowestAllIn(sampleTiers)
  assert.equal(from?.allInCents, 2500)
  assert.equal(from?.currency, 'usd')
  const charged = buyerFeeQuote(from?.allInCents ?? 0, 1)
  assert.equal(charged.totalCents, 2812)
  assert.equal(charged.feeCents, 312)
  assert.equal(buyOffer({ salesMode: 'onsale', tiers: sampleTiers, fromCents: charged.totalCents }).label, 'Buy tickets from $28.12')
  assert.equal(lowestAllIn([]), null)
  assert.equal(buyOffer({ salesMode: 'onsale', tiers: [], fromCents: null }).label, 'Not on sale')
})

test('calendar file uses the venue zone and escapes commas', () => {
  const ics = buildEventIcs({
    uid: 'sample-example-hall@lovenrnb.com',
    title: 'SAMPLE EVENT - not real',
    description: 'Line one, with a comma\nSecond line',
    location: '100 Sample Street, Houston, TX 00000',
    startsAt: new Date('2099-09-10T02:00:00.000Z'),
    endsAt: new Date('2099-09-10T06:00:00.000Z'),
    url: 'https://lovenrnb.com/e/sample-example-hall',
    stampedAt: new Date('2026-12-04T00:00:00.000Z'),
  })
  const unfolded = ics.replace(/\r\n[ \t]/g, '')
  assert.match(unfolded, /^BEGIN:VCALENDAR\r\n/)
  assert.match(unfolded, /BEGIN:VTIMEZONE\r\nTZID:America\/Chicago/)
  assert.match(unfolded, /TZNAME:CDT/)
  assert.match(unfolded, /TZNAME:CST/)
  assert.match(unfolded, /RRULE:FREQ=YEARLY;BYMONTH=3;BYDAY=2SU/)
  assert.match(unfolded, /RRULE:FREQ=YEARLY;BYMONTH=11;BYDAY=1SU/)
  assert.match(unfolded, /DTSTART;TZID=America\/Chicago:20990909T210000/)
  assert.match(unfolded, /DTEND;TZID=America\/Chicago:20990910T010000/)
  assert.doesNotMatch(unfolded, /DTSTART[^:\r\n]*:\d{8}T\d{6}Z/)
  assert.doesNotMatch(unfolded, /DTEND[^:\r\n]*:\d{8}T\d{6}Z/)
  assert.match(unfolded, /SUMMARY:SAMPLE EVENT - not real/)
  assert.match(unfolded, /LOCATION:100 Sample Street\\, Houston\\, TX 00000/)
  assert.match(unfolded, /DESCRIPTION:Line one\\, with a comma\\nSecond line/)
  assert.match(unfolded, /END:VCALENDAR\r\n$/)
  assert.equal(ics.includes('\n') && !ics.includes('\r\n'), false)
})

test('Valentine wall time is America/Chicago with no UTC DTSTART or DTEND', () => {
  const ics = buildEventIcs({
    uid: 'valentines@lovenrnb.com',
    title: "LoveNRnB: The Valentine's Experience",
    description: 'Houston',
    location: 'Houston, TX',
    startsAt: new Date('2027-02-13T04:00:00.000Z'),
    endsAt: new Date('2027-02-13T08:10:00.000Z'),
    timeZone: 'America/Chicago',
    stampedAt: new Date('2026-12-04T00:00:00.000Z'),
  })
  const unfolded = ics.replace(/\r\n[ \t]/g, '')
  assert.match(unfolded, /TZID=America\/Chicago/)
  assert.match(unfolded, /DTSTART;TZID=America\/Chicago:20270212T220000/)
  assert.match(unfolded, /DTEND;TZID=America\/Chicago:20270213T021000/)
  assert.doesNotMatch(unfolded, /DTSTART[^:\r\n]*:\d{8}T\d{6}Z/)
  assert.doesNotMatch(unfolded, /DTEND[^:\r\n]*:\d{8}T\d{6}Z/)
  assert.match(unfolded, /TZOFFSETFROM:-0600/)
  assert.match(unfolded, /TZOFFSETTO:-0500/)
})

test('a missing end time lasts three hours and a hidden address stays off the page', () => {
  const ics = buildEventIcs({
    uid: 'open-ended@lovenrnb.com',
    title: 'Open',
    description: 'Sample',
    location: 'The Example Hall',
    startsAt: new Date('2099-09-10T02:00:00.000Z'),
    endsAt: null,
    stampedAt: new Date('2026-12-04T00:00:00.000Z'),
  })
  assert.match(ics, /DTEND;TZID=America\/Chicago:20990910T000000/)
  assert.doesNotMatch(ics, /DTEND[^:\r\n]*:\d{8}T\d{6}Z/)
  assert.equal(publicAddress({
    address: '100 Sample Street',
    city: 'Houston',
    state: 'TX',
    postalCode: '00000',
  }, { hideAddress: true }), null)
  assert.equal(publicAddress({
    address: '100 Sample Street',
    city: 'Houston',
    state: 'TX',
    postalCode: '00000',
  }), '100 Sample Street, Houston, TX 00000')
})

test('hero photos lead with the cover, then the gallery in saved order', () => {
  const cover = 'https://cdn.example.com/flyer.jpg'
  const gallery = [
    'https://cdn.example.com/crowd.jpg',
    cover,
    'https://cdn.example.com/stage.jpg',
  ]
  assert.deepEqual(eventHeroImages(cover, gallery), [
    cover,
    'https://cdn.example.com/crowd.jpg',
    'https://cdn.example.com/stage.jpg',
  ])
  assert.deepEqual(eventHeroImages(cover, []), [cover])
  assert.deepEqual(eventHeroImages(cover, null), [cover])
  assert.deepEqual(eventHeroImages(null, gallery), gallery)
  assert.deepEqual(eventHeroImages('', ['', 'https://cdn.example.com/only.jpg']), ['https://cdn.example.com/only.jpg'])
  assert.deepEqual(eventHeroImages(null, []), [])
})

test('the from price is the lowest per-person all-in, including a two-ticket bundle', () => {
  const ignored = [
    { priceCents: 0, currency: 'usd', onSale: true, selectable: 20, visibility: 'public', kind: 'comp', admits: 1, bundleSize: 1, reason: null, requiresAccessCode: false },
    { priceCents: 500, currency: 'usd', onSale: true, selectable: 20, visibility: 'hidden', kind: 'ga', admits: 1, bundleSize: 1, reason: null, requiresAccessCode: false },
    { priceCents: 800, currency: 'usd', onSale: true, selectable: 20, visibility: 'public', kind: 'door', admits: 1, bundleSize: 1, reason: null, requiresAccessCode: false },
    { priceCents: 1000, currency: 'usd', onSale: true, selectable: 20, visibility: 'public', kind: 'staff', admits: 1, bundleSize: 1, reason: null, requiresAccessCode: false },
    { priceCents: 100, currency: 'usd', onSale: false, selectable: 0, visibility: 'public', kind: 'ga', admits: 2, bundleSize: 2, reason: 'Sold out', requiresAccessCode: false },
    { priceCents: 400, currency: 'usd', onSale: true, selectable: 4, visibility: 'access_code', kind: 'ga', admits: 1, bundleSize: 1, reason: null, requiresAccessCode: true },
  ]
  const general = { priceCents: 2000, currency: 'usd', onSale: true, selectable: 8, visibility: 'public', kind: 'ga', admits: 1, bundleSize: 1, reason: null, requiresAccessCode: false }
  const bogo = { priceCents: 3000, currency: 'usd', onSale: true, selectable: 8, visibility: 'public', kind: 'ga', admits: 2, bundleSize: 2, reason: null, requiresAccessCode: false }
  const single = buyerFeeQuote(allInBreakdown(2000).allInCents, 1)
  assert.equal(single.totalCents, 2297)
  assert.equal(publicFromCents([...ignored, general]), single.totalCents)
  assert.equal(buyOffer({ salesMode: 'onsale', tiers: [general], fromCents: single.totalCents }).label, 'Buy tickets from $22.97')

  const bundle = buyerFeeQuote(allInBreakdown(3000).allInCents, 2)
  const perPerson = Math.round(bundle.totalCents / 2)
  assert.equal(bundle.totalCents, 3533)
  assert.equal(perPerson, 1767)
  assert.ok(perPerson < single.totalCents)
  const mixed = [...ignored, general, bogo]
  assert.equal(publicFromCents(mixed), perPerson)
  assert.equal(buyOffer({ salesMode: 'onsale', tiers: mixed, fromCents: perPerson }).label, 'Buy tickets from $17.67')
  assert.equal(publicFromCents([]), null)

  const table = { priceCents: 15000, currency: 'usd', onSale: true, selectable: 4, visibility: 'public', kind: 'vip', admits: 1, bundleSize: 1, isTable: true, reason: null, requiresAccessCode: false }
  const tableQuote = buyerFeeQuote(15000, 6)
  assert.equal(tableQuote.totalCents, 16715)
  assert.equal(publicFromCents([table]), tableQuote.totalCents)
  assert.equal(publicFromCents([table, general]), single.totalCents)
})
