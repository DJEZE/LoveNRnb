import './env'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import test from 'node:test'
import { cleanPromoterCode, guestlistState, promoterEarnings, reservationQuote, sectionsLeft } from '../../lib/nightlife/rules'
import { fiftyEvents, thisWeekend } from '../../lib/brands/fifty'
import { embedUrl, cleanUrl } from '../../lib/content/store'
import type { PublicEvent } from '../../lib/tickets/catalog'

test('guestlist: cutoff minute counts, closed switch, cap, defaults to event start', () => {
  const start = new Date('2027-01-09T04:00:00Z')
  const cutoff = new Date('2027-01-09T04:30:00Z') // 10:30 PM Houston
  const s = { guestlistOpen: true, guestlistCutoffAt: cutoff, guestlistCap: 100 }
  assert.equal(guestlistState(s, start, new Date('2027-01-09T04:30:59Z'), 0).open, true)
  assert.equal(guestlistState(s, start, new Date('2027-01-09T04:31:00Z'), 0).open, false)
  assert.equal(guestlistState({ ...s, guestlistOpen: false }, start, new Date('2027-01-08T00:00:00Z'), 0).open, false)
  assert.equal(guestlistState(s, start, new Date('2027-01-08T00:00:00Z'), 99, 2).reason, 'The guestlist is full.')
  assert.equal(guestlistState(null, start, new Date('2027-01-09T04:00:30Z'), 0).open, true)
  assert.equal(guestlistState(null, start, new Date('2027-01-09T04:01:00Z'), 0).open, false)
})

test('sections: fee vs bottle minimum, birthday waiver keeps the minimum, availability', () => {
  const vip = { reservationFeeCents: 10_000, bottleMinimumCents: 50_000, birthdayFeeWaived: true }
  assert.deepEqual(reservationQuote(vip, 'Birthday'), { reservationFeeCents: 0, feeWaived: true, bottleMinimumCents: 50_000 })
  assert.deepEqual(reservationQuote(vip, null), { reservationFeeCents: 10_000, feeWaived: false, bottleMinimumCents: 50_000 })
  assert.equal(reservationQuote({ ...vip, birthdayFeeWaived: false }, 'Anniversary').reservationFeeCents, 10_000)
  assert.equal(sectionsLeft({ quantity: 3, active: true }, 2), 1)
  assert.equal(sectionsLeft({ quantity: 3, active: true }, 5), 0)
  assert.equal(sectionsLeft({ quantity: 3, active: false }, 0), 0)
})

test('promoters: commission on their section fees and arrived guests only', () => {
  const e = promoterEarnings({ sectionCommissionBps: 1000, guestBountyCents: 200 }, [
    { kind: 'section', status: 'confirmed', partySize: 6, feeCents: 10_000 },
    { kind: 'section', status: 'pending', partySize: 6, feeCents: 10_000 },
    { kind: 'birthday', status: 'arrived', partySize: 8, feeCents: 0 },
    { kind: 'guestlist', status: 'arrived', partySize: 3, feeCents: 0 },
    { kind: 'guestlist', status: 'confirmed', partySize: 2, feeCents: 0 },
    { kind: 'guestlist', status: 'declined', partySize: 4, feeCents: 0 },
  ])
  assert.equal(e.sectionCommissionCents, 1_000)
  assert.equal(e.guestsArrived, 3)
  assert.equal(e.guestsSignedUp, 5)
  assert.equal(e.totalCents, 1_000 + 600)
  assert.equal(cleanPromoterCode(' Tony_B!! '), 'tony_b')
})

const ev = (slug: string, startsAt: string, sites: string[]): PublicEvent => ({
  id: slug, slug, name: slug, description: '', longDescription: null, agePolicy: '21+', heroImageUrl: null, extraImages: [], isSample: false,
  salesMode: 'onsale', startsAt, endsAt: null, doorsAt: startsAt, doorsLabel: '', showLabel: '',
  venue: { name: 'Supreme', address: '', city: 'Houston', state: 'TX', postalCode: '', timezone: 'America/Chicago' },
  tiers: [], groups: [], lineup: [], spotifyTrackUrl: null, brand: 'lovenrnb', hosts: { primary: null, cohosts: [] }, sites: sites as PublicEvent['sites'],
})

test('Fifty lists its events (and shared ones) soonest first; This Weekend is Fri–Sun Houston time', () => {
  const now = new Date('2027-01-06T18:00:00Z') // Wednesday
  const fri = ev('fri', '2027-01-09T04:00:00Z', ['fiftyhospitality']) // Fri 10pm
  const sun = ev('sun', '2027-01-11T03:00:00Z', ['fiftyhospitality', 'djeze']) // Sun 9pm
  const nextWeek = ev('next', '2027-01-16T04:00:00Z', ['fiftyhospitality'])
  const other = ev('love', '2027-01-09T04:00:00Z', [])
  const listed = fiftyEvents([nextWeek, other, sun, fri], now)
  assert.deepEqual(listed.map((e) => e.slug), ['fri', 'sun', 'next'])
  assert.deepEqual(thisWeekend(listed, now).map((e) => e.slug), ['fri', 'sun'])
  assert.deepEqual(thisWeekend(listed, new Date('2027-01-10T18:00:00Z')).map((e) => e.slug), ['fri', 'sun'])
})

test('content: only https or site links, YouTube/Vimeo embed', () => {
  assert.equal(cleanUrl('javascript:alert(1)'), null)
  assert.equal(cleanUrl('https://x.com/a'), 'https://x.com/a')
  assert.equal(embedUrl('https://www.youtube.com/watch?v=abc123'), 'https://www.youtube-nocookie.com/embed/abc123')
  assert.equal(embedUrl('https://vimeo.com/12345'), 'https://player.vimeo.com/video/12345')
  assert.equal(embedUrl('https://instagram.com/p/x'), null)
})

test('every nightlife and content admin action checks the admin session', () => {
  const root = path.resolve(__dirname, '../..')
  const src = fs.readFileSync(path.join(root, 'lib/nightlife/admin-actions.ts'), 'utf8')
  const exported = src.match(/export async function \w+/g) ?? []
  const guarded = src.match(/export async function \w+\([^)]*\) \{\n\s+await requireAdmin\(\)/g) ?? []
  assert.equal(guarded.length, exported.length)
  const api = fs.readFileSync(path.join(root, 'app/api/admin/content/route.ts'), 'utf8')
  assert.equal((api.match(/if \(!\(await admin\(req\)\)\)/g) ?? []).length, 3)
})
