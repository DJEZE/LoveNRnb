import assert from 'node:assert/strict'
import test from 'node:test'
import { buyerFeeQuote } from '../../lib/tickets/buyer-fee'
import { publicEventUrl } from '../../lib/tickets/public-url'
import { lowestAllIn } from '../../lib/tickets/money'
import { buyOffer } from '../../lib/tickets/offer'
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

test('calendar file uses UTC stamps and escapes commas', () => {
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
  assert.match(unfolded, /DTSTART:20990910T020000Z/)
  assert.match(unfolded, /DTEND:20990910T060000Z/)
  assert.match(unfolded, /SUMMARY:SAMPLE EVENT - not real/)
  assert.match(unfolded, /LOCATION:100 Sample Street\\, Houston\\, TX 00000/)
  assert.match(unfolded, /DESCRIPTION:Line one\\, with a comma\\nSecond line/)
  assert.match(unfolded, /END:VCALENDAR\r\n$/)
  assert.equal(ics.includes('\n') && !ics.includes('\r\n'), false)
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
  assert.match(ics, /DTEND:20990910T050000Z/)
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
