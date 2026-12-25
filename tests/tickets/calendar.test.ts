import './env'
import assert from 'node:assert/strict'
import test from 'node:test'
import { ANNOUNCED, calendarMonths, cityDates } from '../../lib/calendar'
import type { PublicEvent } from '../../lib/tickets/catalog'

function event(over: Partial<PublicEvent> & { slug: string; startsAt: string }): PublicEvent {
  return {
    id: over.slug, name: over.slug.toUpperCase(), description: '', longDescription: null, agePolicy: '21+', heroImageUrl: null,
    extraImages: [], isSample: false, salesMode: 'onsale', endsAt: null, doorsAt: over.startsAt, doorsLabel: '', showLabel: '',
    venue: { name: 'Tribecca', address: '', city: 'Houston', state: 'TX', postalCode: '', timezone: 'America/Chicago' },
    tiers: [], groups: [], lineup: [], spotifyTrackUrl: null, brand: 'lovenrnb', hosts: { primary: null, cohosts: [] }, sites: [], ...over,
  }
}

test('calendar: upcoming only, soonest first, grouped by month with local date and time', () => {
  const now = new Date('2027-01-10T12:00:00Z')
  const months = calendarMonths([
    event({ slug: 'mar', startsAt: '2027-03-05T02:00:00Z' }),
    event({ slug: 'past', startsAt: '2026-12-01T02:00:00Z' }),
    event({ slug: 'feb-late', startsAt: '2027-02-27T02:00:00Z', venue: { name: 'Twins', address: '', city: 'Austin', state: 'TX', postalCode: '', timezone: 'America/Chicago' } }),
    event({ slug: 'feb-early', startsAt: '2027-02-13T02:00:00Z', endsAt: '2027-02-13T08:00:00Z' }),
    event({ slug: 'sample', startsAt: '2027-02-20T02:00:00Z', isSample: true }),
  ], now, [])
  assert.deepEqual(months.map((m) => m.label), ['February 2027', 'March 2027'])
  assert.deepEqual(months[0].rows.map((r) => r.slug), ['feb-early', 'feb-late'])
  // 02:00 UTC on Feb 13 is 8 PM Friday Feb 12 in Houston
  assert.equal(months[0].rows[0].dateLabel, 'Feb 12')
  assert.equal(months[0].rows[0].weekday, 'Fri')
  assert.equal(months[0].rows[0].timeLabel, '8 PM')
  assert.equal(months[0].rows[0].location, 'Houston, TX')
  assert.equal(months[0].rows[0].href, '/e/feb-early')
  assert.equal(months[0].rows[0].actionLabel, 'Tickets')
})

test('calendar: tonight stays until it ends, empty list gives no months', () => {
  const during = new Date('2027-02-13T05:00:00Z')
  assert.equal(calendarMonths([event({ slug: 'now', startsAt: '2027-02-13T02:00:00Z', endsAt: '2027-02-13T08:00:00Z' })], during, []).length, 1)
  assert.equal(calendarMonths([event({ slug: 'done', startsAt: '2027-02-13T02:00:00Z', endsAt: '2027-02-13T08:00:00Z' })], new Date('2027-02-13T09:00:00Z'), []).length, 0)
  assert.deepEqual(calendarMonths([], during, []), [])
})

test('calendar: announced dates with no tickets go to Laylo, and drop off once an event covers them', () => {
  const now = new Date('2027-01-10T12:00:00Z')
  const months = calendarMonths([], now)
  const rows = months.flatMap((m) => m.rows)
  assert.equal(rows.length, ANNOUNCED.length)
  assert.deepEqual(rows.map((r) => r.dateLabel), ['Feb 19', 'Feb 26', 'Feb 27', 'Mar 15–21', 'Apr 3', 'Apr 15', 'Apr 17'])
  for (const row of rows) {
    assert.equal(row.external, true)
    assert.match(row.href, /^https:\/\/laylo\.com\/lovenrnb_\//)
    assert.equal(row.actionLabel, 'Early Access')
  }
  // a real Austin event on Feb 26 replaces the announced one and links to its ticket page
  const live = event({ slug: 'austin-drake', startsAt: '2027-02-27T02:00:00Z', venue: { name: 'Twins', address: '', city: 'Austin', state: 'TX', postalCode: '', timezone: 'America/Chicago' } })
  const merged = calendarMonths([live], now).flatMap((m) => m.rows)
  assert.equal(merged.filter((r) => r.title === 'Drake vs. Chris Brown').length, 0)
  assert.equal(merged.find((r) => r.slug === 'austin-drake')?.href, '/e/austin-drake')
  assert.equal(merged.length, ANNOUNCED.length)
  // past dates fall away
  assert.equal(calendarMonths([], new Date('2027-04-20T12:00:00Z')).length, 0)
})

test('city pages: a new event in the city lands in date order with the announced dates', () => {
  const now = new Date('2027-01-10T12:00:00Z')
  const houston = (slug: string, startsAt: string, name: string) =>
    event({ slug, name, startsAt })
  const rows = cityDates([
    houston('late', '2027-05-01T02:00:00Z', 'Late Night'),
    houston('valentines', '2027-02-13T02:00:00Z', "Valentine's"),
    houston('bey-rih', '2027-03-06T02:00:00Z', 'Beyonce v Rihanna'),
    event({ slug: 'atx', startsAt: '2027-02-20T02:00:00Z', venue: { name: 'Twins', address: '', city: 'Austin', state: 'TX', postalCode: '', timezone: 'America/Chicago' } }),
  ], now, 'houston')
  assert.deepEqual(rows.map((r) => r.title.toUpperCase()), ["VALENTINE'S", 'DJEZE & FRIENDS', 'BEYONCE V RIHANNA', 'ROAD TO LOVENRNB FEST', 'LATE NIGHT'])
  assert.deepEqual(rows.map((r) => r.slug).filter((slug) => !slug.startsWith('announced')), ['valentines', 'bey-rih', 'late'])
  assert.ok(rows.every((r) => r.city === 'Houston'))
  assert.deepEqual(cityDates([], now, 'Nowhere'), [])
})

test('night count headline always matches the real number of dates', async () => {
  const { nightsHeadline } = await import('../../lib/calendar')
  assert.equal(nightsHeadline(0), '')
  assert.equal(nightsHeadline(1), 'One Night')
  assert.equal(nightsHeadline(2), 'Two Nights')
  assert.equal(nightsHeadline(3), 'Three Nights')
  assert.equal(nightsHeadline(12), '12 Nights')
})
