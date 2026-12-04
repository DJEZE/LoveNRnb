import assert from 'node:assert/strict'
import test from 'node:test'
import { allInBreakdown, lowestAllIn, orderAllIn } from '../../lib/tickets/money'
import { buyOffer } from '../../lib/tickets/offer'
import { buildEventIcs } from '../../lib/tickets/ics'
import { publicAddress } from '../../lib/tickets/event-display'

const sampleTiers = [
  { priceCents: 1000, currency: 'usd', onSale: false, selectable: 0, visibility: 'public', reason: 'Sold out', requiresAccessCode: false },
  { priceCents: 7500, currency: 'usd', onSale: true, selectable: 4, visibility: 'public', reason: null, requiresAccessCode: false },
  { priceCents: 2500, currency: 'usd', onSale: true, selectable: 6, visibility: 'public', reason: null, requiresAccessCode: false },
  { priceCents: 500, currency: 'usd', onSale: true, selectable: 2, visibility: 'access_code', reason: null, requiresAccessCode: true },
]

test('all-in from price is the cheapest public ticket still on sale', () => {
  const from = lowestAllIn(sampleTiers)
  assert.equal(from?.allInCents, 2500)
  assert.equal(from?.feeCents, 0)
  assert.equal(from?.currency, 'usd')
  assert.equal(buyOffer({ salesMode: 'onsale', tiers: sampleTiers }).label, 'Buy tickets from $25.00')
  assert.equal(lowestAllIn([]), null)
})

test('order summary service fee comes from the all-in breakdown', () => {
  const quote = allInBreakdown(2500)
  assert.deepEqual(quote, { allInCents: 2500, feeCents: 0 })
  const order = orderAllIn([
    { priceCents: 2500, quantity: 2 },
    { priceCents: 7500, quantity: 1 },
  ])
  assert.deepEqual(order, { faceCents: 12500, feeCents: 0, totalCents: 12500 })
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
