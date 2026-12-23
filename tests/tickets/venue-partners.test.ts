import './env'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import test from 'node:test'
import { chooseVenue, eventAllowed, matchPartnerRows, type PartnerRow } from '../../lib/partners/access'
import { eventsCsv, revenueCsv, settlementsCsv, toCsv } from '../../lib/partners/csv'
import { filterEvents } from '../../lib/partners/data'
import { eventPhase, orderNetFace, summarizeEvent, type RawOrder, type RawTicket, type RawTier, type VenueEvent } from '../../lib/partners/metrics'
import { barCommission, computeSettlement, DJEZE_AND_FRIENDS_TERMS, EMPTY_TERMS, parseTerms, type SettlementFigures } from '../../lib/partners/revenue'

const BALD_KITTY = 'venue_bald_kitty'
const OTHER = 'venue_other'
const row = (over: Partial<PartnerRow>): PartnerRow => ({ id: 'u1', venueId: BALD_KITTY, email: 'owner@baldkitty.com', clerkUserId: null, active: true, ...over })

test('access: verified invite email matches on first sign-in, then only that Clerk user', () => {
  const who = { clerkUserId: 'user_owner', verifiedEmails: ['Owner@BaldKitty.com'] }
  assert.equal(matchPartnerRows([row({})], who).length, 1)
  // bound to someone else: the same email does not get in
  assert.equal(matchPartnerRows([row({ clerkUserId: 'user_other' })], who).length, 0)
  assert.equal(matchPartnerRows([row({ clerkUserId: 'user_owner' })], { clerkUserId: 'user_owner', verifiedEmails: [] }).length, 1)
  // an unverified / different email gets nothing
  assert.equal(matchPartnerRows([row({})], { clerkUserId: 'x', verifiedEmails: ['someone@else.com'] }).length, 0)
})

test('access: deactivated accounts are denied', () => {
  assert.equal(matchPartnerRows([row({ active: false, clerkUserId: 'user_owner' })], { clerkUserId: 'user_owner', verifiedEmails: [] }).length, 0)
})

test('access: a venue id from the browser is only a choice among allowed venues', () => {
  assert.equal(chooseVenue([BALD_KITTY], undefined), BALD_KITTY)
  assert.equal(chooseVenue([BALD_KITTY], BALD_KITTY), BALD_KITTY)
  assert.equal(chooseVenue([BALD_KITTY], OTHER), null)
  assert.equal(chooseVenue([], BALD_KITTY), null)
  assert.equal(chooseVenue([BALD_KITTY, OTHER], OTHER), OTHER)
})

test('access: events follow events.venue_id — new, past and reassigned events', () => {
  const allowed = [BALD_KITTY]
  assert.equal(eventAllowed(allowed, { venueId: BALD_KITTY }), true) // new or historical, any brand or series
  assert.equal(eventAllowed(allowed, { venueId: OTHER }), false)
  const event = { venueId: BALD_KITTY }
  event.venueId = OTHER // reassigned by an admin
  assert.equal(eventAllowed(allowed, event), false)
  assert.equal(eventAllowed(allowed, null), false)
})

test('bar commission: flat vs progressive, DJEZE & FRIENDS tiers', () => {
  const tiers = DJEZE_AND_FRIENDS_TERMS.barTiers
  assert.equal(barCommission(499_999, 'flat', tiers), 0)
  assert.equal(barCommission(500_000, 'flat', tiers), 25_000) // 5% of $5,000
  assert.equal(barCommission(1_200_000, 'flat', tiers), 120_000) // 10% of $12,000
  assert.equal(barCommission(1_600_000, 'flat', tiers), 240_000) // 15% of $16,000
  // progressive: 5% of 5k–10k + 10% of 10k–15k + 15% above 15k
  assert.equal(barCommission(1_200_000, 'progressive', tiers), 25_000 + 20_000)
  assert.equal(barCommission(1_600_000, 'progressive', tiers), 25_000 + 50_000 + 15_000)
  assert.equal(barCommission(2_000_000, 'none', tiers), 0)
})

const figures = (over: Partial<SettlementFigures> = {}): SettlementFigures => ({
  onlineNetCents: 0, platformDoorNetCents: 0, onlineProcessingFeeCents: 0, doorProcessingFeeCents: 0,
  externalDoor: [], barSalesCents: 0, deductionCents: 0, adjustmentCents: 0, ...over,
})

test('settlement: DJEZE & FRIENDS 50/50 with bar commission and $500 DJ budget', () => {
  const r = computeSettlement(DJEZE_AND_FRIENDS_TERMS, figures({
    onlineNetCents: 400_000, onlineProcessingFeeCents: 12_000,
    platformDoorNetCents: 50_000, doorProcessingFeeCents: 1_500,
    externalDoor: [{ cents: 30_000, collectedBy: 'venue' }],
    barSalesCents: 1_100_000,
  }))
  // online 4000-120 = 3880; door 500+300-15 = 785; venue gets half of each
  assert.equal(r.onlineDistributableCents, 388_000)
  assert.equal(r.doorDistributableCents, 78_500)
  assert.equal(r.venueTicketShareCents, 194_000 + 39_250)
  assert.equal(r.organizerTicketShareCents, 194_000 + 39_250)
  assert.equal(r.barCommissionCents, 110_000) // 10% flat at $11k
  assert.equal(r.venueReimbursesCents, 50_000)
  // organizer owes venue its share, less the door cash the venue already holds, less bar commission and DJ budget
  assert.equal(r.netToVenueCents, 233_250 - 30_000 - 110_000 - 50_000)
  assert.equal(r.payingParty, 'organizer')
  assert.equal(r.receivingParty, 'venue')
})

test('settlement: refunds and processing fees', () => {
  // refunds take only the face share off ticket revenue
  assert.deepEqual(orderNetFace({ faceCents: 2000, discountCents: 0, totalCents: 2349, refundedCents: 2349 }), { grossCents: 2000, refundCents: 2000, netCents: 0 })
  assert.deepEqual(orderNetFace({ faceCents: 4000, discountCents: 0, totalCents: 4698, refundedCents: 2349 }), { grossCents: 4000, refundCents: 2000, netCents: 2000 })
  assert.deepEqual(orderNetFace({ faceCents: 0, discountCents: 0, totalCents: 0, refundedCents: 0 }), { grossCents: 0, refundCents: 0, netCents: 0 })
  const base = { ...EMPTY_TERMS, onlineVenueBps: 5000 }
  assert.equal(computeSettlement({ ...base, processingFees: 'shared' }, figures({ onlineNetCents: 10_000, onlineProcessingFeeCents: 400 })).venueTicketShareCents, 4800)
  assert.equal(computeSettlement({ ...base, processingFees: 'organizer' }, figures({ onlineNetCents: 10_000, onlineProcessingFeeCents: 400 })).venueTicketShareCents, 5000)
  assert.equal(computeSettlement({ ...base, processingFees: 'venue' }, figures({ onlineNetCents: 10_000, onlineProcessingFeeCents: 400 })).venueTicketShareCents, 4600)
})

test('settlement: guarantee, rental, adjustments, venue owes organizer', () => {
  const t = { ...EMPTY_TERMS, onlineVenueBps: 1000, guaranteeCents: 50_000, rentalFeeCents: 20_000 }
  const r = computeSettlement(t, figures({ onlineNetCents: 100_000, adjustmentCents: -5_000 }))
  assert.equal(r.guaranteeTopUpCents, 40_000)
  assert.equal(r.venueTicketShareCents, 50_000)
  assert.equal(r.netToVenueCents, 50_000 + 20_000 - 5_000)
  const owes = computeSettlement({ ...EMPTY_TERMS, barMethod: 'flat', barTiers: [{ thresholdCents: 0, bps: 1000 }] }, figures({ barSalesCents: 100_000 }))
  assert.equal(owes.payingParty, 'venue')
  assert.equal(owes.totalCents, 10_000)
})

test('settlement: a stored snapshot does not change when the agreement changes later', () => {
  const v1 = parseTerms(JSON.parse(JSON.stringify(DJEZE_AND_FRIENDS_TERMS)))
  const f = figures({ onlineNetCents: 100_000 })
  const snapshot = JSON.parse(JSON.stringify({ terms: v1, result: computeSettlement(v1, f) }))
  const v2 = parseTerms({ ...v1, onlineVenueBps: 6000 })
  assert.notEqual(computeSettlement(v2, f).venueTicketShareCents, snapshot.result.venueTicketShareCents)
  assert.equal(computeSettlement(parseTerms(snapshot.terms), f).venueTicketShareCents, 50_000)
})

test('money is integer cents; bad terms fall back safely', () => {
  const t = parseTerms({ onlineVenueBps: '33.333', doorVenueBps: 99999, barMethod: 'weird', barTiers: [{ thresholdCents: 1, bps: 0 }], processingFees: 'nope' })
  assert.equal(t.onlineVenueBps, 33)
  assert.equal(t.doorVenueBps, 10_000)
  assert.equal(t.barMethod, 'none')
  assert.equal(t.barTiers.length, 0)
  assert.equal(t.processingFees, 'shared')
  const r = computeSettlement({ ...EMPTY_TERMS, onlineVenueBps: 3333 }, figures({ onlineNetCents: 1001 }))
  assert.ok(Number.isInteger(r.venueTicketShareCents) && Number.isInteger(r.organizerTicketShareCents))
  assert.equal(r.venueTicketShareCents + r.organizerTicketShareCents, 1001)
})

const tiers: RawTier[] = [
  { id: 'ga', name: 'GA', kind: 'ga', priceCents: 2000, inventoryCap: 100, soldCount: 3, admits: 1, bundleSize: 1 },
  { id: 'rsvp', name: 'Ladies Free RSVP', kind: 'ga', priceCents: 0, inventoryCap: 50, soldCount: 2, admits: 1, bundleSize: 1 },
  { id: 'comp', name: 'Comp', kind: 'comp', priceCents: 0, inventoryCap: 10, soldCount: 1, admits: 1, bundleSize: 1 },
]
const at = new Date('2026-12-20T02:00:00Z')
const orders: RawOrder[] = [
  { id: 'o1', status: 'paid', faceCents: 4000, discountCents: 0, totalCents: 4698, stripeFeeCents: 166, paidAt: at, createdAt: at, isDoor: false, refundedCents: 0 },
  { id: 'o2', status: 'paid', faceCents: 2000, discountCents: 0, totalCents: 2349, stripeFeeCents: 98, paidAt: at, createdAt: at, isDoor: true, refundedCents: 0 },
  { id: 'o3', status: 'paid', faceCents: 0, discountCents: 0, totalCents: 0, stripeFeeCents: null, paidAt: at, createdAt: at, isDoor: false, refundedCents: 0 },
  { id: 'o4', status: 'paid', faceCents: 0, discountCents: 0, totalCents: 0, stripeFeeCents: null, paidAt: at, createdAt: at, isDoor: false, refundedCents: 0 },
  { id: 'failed', status: 'failed', faceCents: 9999, discountCents: 0, totalCents: 9999, stripeFeeCents: 0, paidAt: null, createdAt: at, isDoor: false, refundedCents: 0 },
]
const tickets: RawTicket[] = [
  { orderId: 'o1', ticketTypeId: 'ga', status: 'checked_in', checkedInAt: new Date('2026-12-21T04:05:00Z') },
  { orderId: 'o1', ticketTypeId: 'ga', status: 'issued', checkedInAt: null },
  { orderId: 'o2', ticketTypeId: 'ga', status: 'checked_in', checkedInAt: new Date('2026-12-21T04:20:00Z') },
  { orderId: 'o3', ticketTypeId: 'rsvp', status: 'checked_in', checkedInAt: new Date('2026-12-21T03:50:00Z') },
  { orderId: 'o3', ticketTypeId: 'rsvp', status: 'issued', checkedInAt: null },
  { orderId: 'o4', ticketTypeId: 'comp', status: 'issued', checkedInAt: null },
  { orderId: 'failed', ticketTypeId: 'ga', status: 'issued', checkedInAt: null },
]

test('event summary: paid / free RSVP / comp split, online vs door, check-ins, no failed orders', () => {
  const x = summarizeEvent({ tiers, orders, tickets, timeZone: 'America/Chicago', capacity: 350, ended: true })
  assert.equal(x.ticketsSold, 6)
  assert.equal(x.paidTickets, 3)
  assert.equal(x.freeRsvps, 2)
  assert.equal(x.compTickets, 1)
  assert.equal(x.grossCents, 6000) // buyer fees never included
  assert.equal(x.onlineNetCents, 4000)
  assert.equal(x.doorNetCents, 2000)
  assert.equal(x.onlineFeeCents, 166)
  assert.equal(x.checkedIn, 3)
  assert.equal(x.paidCheckedIn, 2)
  assert.equal(x.freeCheckedIn, 1)
  assert.equal(x.rsvpConversionRate, 50)
  assert.equal(x.noShowRate, 50)
  assert.equal(x.unscanned, 3)
  assert.equal(x.byTier.find((t) => t.id === 'ga')?.revenueCents, 6000)
  assert.equal(x.capacityUsedPct, Math.round((3 / 350) * 1000) / 10)
})

const ev = (id: string, startsAt: string, series: string | null = null): VenueEvent => ({
  id, name: id, slug: id, status: 'published', startsAt: new Date(startsAt), endsAt: null, doorsAt: new Date(startsAt),
  agePolicy: '21+', ageMinimum: 21, admissionCap: null, imageUrl: null, timeZone: 'America/Chicago', series, agreementFamily: null,
})

test('event filters: upcoming / past / live, series, name, month, year, date range', () => {
  const now = new Date('2026-12-23T12:00:00Z')
  const events = [ev('Bald Kitty Fridays', '2026-12-26T03:00:00Z', 'Bald Kitty Fridays'), ev('DJEZE & FRIENDS', '2026-11-08T03:00:00Z', 'DJEZE & FRIENDS'), ev('NYE', '2027-01-01T03:00:00Z')]
  assert.equal(eventPhase(events[0], now), 'upcoming')
  assert.equal(eventPhase(events[1], now), 'past')
  assert.equal(eventPhase(ev('x', '2026-12-23T10:00:00Z'), now), 'live')
  assert.deepEqual(filterEvents(events, { phase: 'past' }, now).map((e) => e.id), ['DJEZE & FRIENDS'])
  assert.deepEqual(filterEvents(events, { series: 'DJEZE & FRIENDS' }, now).map((e) => e.id), ['DJEZE & FRIENDS'])
  assert.deepEqual(filterEvents(events, { q: 'kitty' }, now).map((e) => e.id), ['Bald Kitty Fridays'])
  assert.deepEqual(filterEvents(events, { month: '2026-12' }, now).map((e) => e.id), ['Bald Kitty Fridays', 'NYE']) // NYE is Dec 31 in Houston
  assert.deepEqual(filterEvents(events, { year: '2027' }, now).map((e) => e.id), [])
  assert.deepEqual(filterEvents(events, { from: '2026-12-01', to: '2026-12-31' }, now).map((e) => e.id), ['Bald Kitty Fridays'])
})

test('exports: no customer details, formula-safe, only the rows passed in', () => {
  const events = [ev('Bald Kitty Fridays', '2026-12-26T03:00:00Z')]
  const summaries = new Map([[events[0].id, summarizeEvent({ tiers, orders, tickets, timeZone: 'America/Chicago', capacity: 350, ended: false })]])
  for (const csv of [eventsCsv(events, summaries), revenueCsv(events, summaries, new Map()), settlementsCsv([], events)]) {
    const head = csv.split('\r\n')[0]
    assert.doesNotMatch(head, /email|phone|buyer|customer|first_name|last_name|stripe|card|fee_revenue|buyer_fee/i)
  }
  assert.equal(toCsv(['a'], [['=HYPERLINK("x")']]).split('\r\n')[1], `"'=HYPERLINK(""x"")"`)
  assert.equal(toCsv(['a'], [['-12.50']]).split('\r\n')[1], '-12.50')
})

const root = path.resolve(__dirname, '../..')
function filesUnder(dir: string): string[] {
  const out: string[] = []
  for (const entry of fs.readdirSync(path.join(root, dir), { withFileTypes: true })) {
    const rel = path.join(dir, entry.name)
    if (entry.isDirectory()) out.push(...filesUnder(rel))
    else if (/\.(ts|tsx)$/.test(entry.name)) out.push(rel)
  }
  return out
}

test('every partner page and API checks access on the server and is never cached', () => {
  const pages = filesUnder('app/partner').filter((f) => f.endsWith('page.tsx'))
  assert.ok(pages.length >= 9)
  for (const f of pages) {
    const src = fs.readFileSync(path.join(root, f), 'utf8')
    assert.match(src, /partnerContext\(/, `${f} must call partnerContext`)
    assert.match(src, /force-dynamic/, `${f} must be dynamic`)
    if (f.includes('[id]')) assert.match(src, /partnerEvent\(|loadSettlements\(\[ctx\.venue\.venueId\]\)/, `${f} must check the id belongs to the venue`)
  }
  for (const f of filesUnder('app/api/partner')) {
    const src = fs.readFileSync(path.join(root, f), 'utf8')
    assert.match(src, /currentPartner\(\)/, `${f} must check the partner`)
    assert.match(src, /PARTNER_NO_STORE/, `${f} must send no-store`)
  }
  for (const f of [...filesUnder('app/partner'), ...filesUnder('app/api/partner'), ...filesUnder('lib/partners')]) {
    assert.doesNotMatch(fs.readFileSync(path.join(root, f), 'utf8'), /unstable_cache|revalidate\s*=\s*\d/, `${f} must not share a cache`)
  }
})

test('partner data never selects customer contact details; partners cannot reach admin actions', () => {
  for (const f of ['lib/partners/metrics.ts', 'lib/partners/data.ts', 'lib/partners/csv.ts', 'lib/partners/live.ts']) {
    const src = fs.readFileSync(path.join(root, f), 'utf8')
    assert.doesNotMatch(src, /\b(email|phone|buyerFirstName|buyerLastName|buyerPhone|holderName|holderEmail|buyerFeeCents)\s*:\s*true/, f)
  }
  const actions = fs.readFileSync(path.join(root, 'lib/partners/admin-actions.ts'), 'utf8')
  const exported = actions.match(/export async function \w+/g) ?? []
  const guarded = actions.match(/export async function \w+\([^)]*\) \{\n\s+(const actor = )?await requireAdmin\(\)/g) ?? []
  assert.ok(exported.length >= 10)
  assert.equal(guarded.length, exported.length, 'every admin action must start with requireAdmin()')
  for (const f of filesUnder('app/partner')) {
    assert.doesNotMatch(fs.readFileSync(path.join(root, f), 'utf8'), /admin-actions|'use server'/, `${f} must not import write actions`)
  }
})
