import './env'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import test from 'node:test'
import { CAPABILITIES, pickMember, type MemberRow } from '../../lib/fiftyfridays/access'
import { DEFAULT_SETTINGS, parseSettings, PLAN_SECTIONS, TONES } from '../../lib/fiftyfridays/config'
import { barCommission, DEFAULT_BAR_TERMS, DEFAULT_EXPENSES, weeklyPnl } from '../../lib/fiftyfridays/finance'
import { pushBrevo, pushLaylo } from '../../lib/fiftyfridays/sync'
import { bookingFridays, clockLabel, isFriday, nightTime } from '../../lib/fiftyfridays/time'

test('floor plan: 32 sections, right bottle minimums, nothing overlaps', () => {
  assert.equal(PLAN_SECTIONS.length, 32)
  const of = (t: string) => PLAN_SECTIONS.filter((p) => p.tone === t).map((p) => p.code).join(',')
  assert.equal(of('blue'), '1,2,3,4,5,6,7,8,11,14,17,20,21,22,23,24,25,26')
  assert.equal(of('orange'), '9,10,12,13,15,16,18,19')
  assert.equal(of('purple'), 'S3,S4,S5,S6')
  assert.equal(of('green'), 'S1,S2')
  assert.deepEqual([TONES.blue, TONES.orange, TONES.purple, TONES.green].map((t) => t.bottles), [2, 3, 4, 5])
  for (const a of PLAN_SECTIONS) for (const b of PLAN_SECTIONS) {
    if (a !== b) assert.ok(a.x + a.w <= b.x || b.x + b.w <= a.x || a.y + a.h <= b.y || b.y + b.h <= a.y, `${a.code} overlaps ${b.code}`)
  }
})

test('schedule: eight Fridays from launch, rolling, and past midnight is still Friday night', () => {
  const at = (iso: string) => bookingFridays({ now: new Date(iso), startDate: '2027-01-22', weeks: 8 })
  const first = at('2026-12-24T18:00:00Z')
  assert.equal(first.length, 8)
  assert.deepEqual([first[0], first[7]], ['2027-01-22', '2027-03-12'])
  assert.ok(first.every(isFriday))
  assert.equal(at('2027-01-23T07:30:00Z')[0], '2027-01-22') // 1:30 AM Saturday
  assert.equal(at('2027-01-23T12:30:00Z')[0], '2027-01-29') // 6:30 AM Saturday
  assert.equal(bookingFridays({ now: new Date('2026-12-24T00:00:00Z'), startDate: '2027-01-20', weeks: 1 })[0], '2027-01-22')
})

test('times: close is after midnight, and daylight saving moves the UTC instant, not the clock', () => {
  assert.equal(nightTime('2027-03-12', '23:30').toISOString(), '2027-03-13T05:30:00.000Z') // CST
  assert.equal(nightTime('2027-03-19', '23:30').toISOString(), '2027-03-20T04:30:00.000Z') // CDT
  assert.equal(nightTime('2027-11-05', '02:00').toISOString(), '2027-11-06T07:00:00.000Z') // last CDT Friday
  assert.equal(nightTime('2027-11-12', '02:00').toISOString(), '2027-11-13T08:00:00.000Z')
  assert.equal(nightTime('2027-01-22', '02:00').getTime() - nightTime('2027-01-22', '22:00').getTime(), 4 * 3_600_000)
  assert.equal(clockLabel('23:30'), '11:30 PM')
  assert.equal(clockLabel('00:15'), '12:15 AM')
})

test('settings: no paid price is on sale until one is approved, and junk falls back safely', () => {
  assert.ok(DEFAULT_SETTINGS.admissions.filter((a) => ['early', 'ga', 'late', 'occasion'].includes(a.key)).every((a) => a.priceCents === null))
  const s = parseSettings({ doors: '99:99', sectionFeeCents: -5, blockedSections: ['1', 'nope'], admissions: [{ key: 'ladies', priceCents: 500 }, { key: 'ga', priceCents: 2000 }, { key: 'evil', priceCents: 1 }], flyerUrl: 'javascript:x' })
  assert.equal(s.doors, '22:00')
  assert.deepEqual(s.blockedSections, ['S5', '1'])
  assert.equal(s.admissions.find((a) => a.key === 'ladies')!.priceCents, 0)
  assert.equal(s.admissions.find((a) => a.key === 'ga')!.priceCents, 2000)
  assert.equal(s.admissions.length, DEFAULT_SETTINGS.admissions.length)
  assert.equal(s.flyerUrl, null)
  assert.deepEqual(s.celebration.sections, PLAN_SECTIONS.filter((p) => p.tone === 'blue').map((p) => p.code))
})

test('bar commission: unknown until the contract method is confirmed, then full or incremental, with an optional cap', () => {
  const full = { ...DEFAULT_BAR_TERMS, method: 'full' as const }
  const inc = { ...DEFAULT_BAR_TERMS, method: 'incremental' as const }
  assert.equal(barCommission(1_200_000, { ...DEFAULT_BAR_TERMS, method: 'unset' }), null)
  assert.equal(barCommission(null, full), null)
  assert.deepEqual([499_999, 500_000, 1_200_000, 2_500_000].map((c) => barCommission(c, full)), [0, 50_000, 180_000, 750_000])
  assert.equal(barCommission(1_200_000, inc), 50_000 + 30_000)
  assert.equal(barCommission(2_500_000, { ...full, maxBps: 2000 }), 500_000)
})

test('P&L: promoter commission is a liability, not revenue; unreported bar sales are not $0 commission', () => {
  assert.equal(DEFAULT_EXPENSES.reduce((s, e) => s + e.cents, 0), 77_500)
  const base = { admissionCents: 100_000, retainedFeesCents: 5_000, sectionFeesCents: 30_000, promoterCommissionCents: 20_000, sectionBottleCents: null, generalBarCents: null, sponsorshipCents: 0, otherRevenueCents: 0, expenses: DEFAULT_EXPENSES, barTerms: { ...DEFAULT_BAR_TERMS, method: 'unset' as const } }
  const a = weeklyPnl(base)
  assert.deepEqual([a.retainedSectionCents, a.revenueCents, a.profitCents, a.barCommissionCents, a.complete], [10_000, 115_000, 37_500, null, false])
  const b = weeklyPnl({ ...base, sectionBottleCents: 700_000, generalBarCents: 500_000, barTerms: { ...DEFAULT_BAR_TERMS, method: 'full' } })
  assert.deepEqual([b.barTotalCents, b.barCommissionCents, b.profitCents], [1_200_000, 180_000, 217_500])
})

test('roles: each one gets only its own tools, and an invite only matches a verified email', () => {
  assert.deepEqual(CAPABILITIES.promoter, ['own', 'guestlist'])
  assert.deepEqual(CAPABILITIES.door, ['door'])
  for (const role of ['lead', 'promoter', 'door', 'venue'] as const) for (const c of ['finance', 'manage', 'members', 'contacts', 'overview'] as const) assert.ok(!CAPABILITIES[role].includes(c), `${role} ${c}`)
  const row = (o: Partial<MemberRow>): MemberRow => ({ id: '1', role: 'promoter', email: 'a@b.com', name: 'A', clerk_user_id: null, promoter_id: 'p', active: true, ...o })
  assert.equal(pickMember([row({})], { userId: 'u', emails: ['A@B.com'] })?.id, '1')
  assert.equal(pickMember([row({ clerk_user_id: 'other' })], { userId: 'u', emails: ['a@b.com'] }), null)
  assert.equal(pickMember([row({ active: false })], { userId: 'u', emails: ['a@b.com'] }), null)
  assert.equal(pickMember([row({}), row({ id: '2', role: 'lead' })], { userId: 'u', emails: ['a@b.com'] })?.role, 'lead')
})

const job = { kind: 'section', name: 'Ada Love', email: 'a@b.com', phone: '(713) 555-0101', email_consent: true, sms_consent: false, visits: BigInt(2), last_visit: null, bstatus: 'confirmed' }
type Call = { url: string; body: Record<string, unknown> | null }
function brevo(existing: unknown, posts: number[]) {
  const calls: Call[] = []
  const f = (async (url: string, init?: RequestInit) => {
    calls.push({ url, body: init?.body ? JSON.parse(init.body as string) : null })
    if (init?.method !== 'POST') return existing ? new Response(JSON.stringify(existing)) : new Response('', { status: 404 })
    return new Response(posts.length > 1 || posts[0] !== 204 ? 'attribute missing' : null, { status: posts.shift()! })
  }) as unknown as typeof fetch
  return { f, calls }
}

test('Brevo: no consent sends nothing, unsubscribes stay unsubscribed, names and other brands are kept', async () => {
  const none = brevo(null, [204])
  assert.equal((await pushBrevo({ ...job, email_consent: false }, { BREVO_API_KEY: 'k' }, none.f)).status, 'skipped')
  assert.equal(none.calls.length, 0)
  const out = brevo({ emailBlacklisted: true, attributes: {} }, [204])
  assert.equal((await pushBrevo(job, { BREVO_API_KEY: 'k' }, out.f)).status, 'skipped')
  assert.equal(out.calls.length, 1)
  const ok = brevo({ attributes: { FIRSTNAME: 'Adaeze', CITY: 'Austin', EXPERIENCE: 'LoveNRnB' } }, [204])
  assert.equal((await pushBrevo(job, { BREVO_API_KEY: 'k', BREVO_LIST_ID: '3', BREVO_LIST_ID_FIFTYFRIDAYS: '9' }, ok.f)).status, 'done')
  const body = ok.calls[1].body as { attributes: Record<string, unknown>; listIds: number[]; emailBlacklisted?: boolean }
  assert.deepEqual([body.attributes.FIRSTNAME, body.attributes.CITY, body.attributes.EXPERIENCE, body.attributes.SMS], [undefined, 'Austin, Houston', 'LoveNRnB, FIFTY FRIDAYS', undefined])
  assert.deepEqual(body.listIds, [3, 9])
  assert.equal('emailBlacklisted' in body, false)
})

test('Brevo: a missing custom field still syncs the contact; an outage is retried', async () => {
  const miss = brevo(null, [400, 204])
  const r = await pushBrevo(job, { BREVO_API_KEY: 'k' }, miss.f)
  assert.equal(r.status, 'done')
  assert.match(r.note!, /without extra fields/)
  assert.equal((await pushBrevo(job, { BREVO_API_KEY: 'k' }, brevo(null, [500]).f)).status, 'retry')
})

test('Laylo: the phone is only sent with text consent', async () => {
  const sent: unknown[] = []
  const send = (async (b: unknown) => { sent.push(b); return { ok: true } }) as never
  assert.equal((await pushLaylo({ ...job, email_consent: false }, {}, send)).status, 'skipped')
  await pushLaylo(job, {}, send)
  await pushLaylo({ ...job, sms_consent: true }, {}, send)
  assert.deepEqual(sent, [{ email: 'a@b.com', name: 'Ada Love', phone: null }, { email: '', name: 'Ada Love', phone: '+17135550101' }])
})

test('every public or general event list leaves the internal Friday records out', () => {
  const root = path.resolve(__dirname, '../..')
  for (const f of ['lib/tickets/catalog.ts', 'lib/mobile-events.ts', 'lib/live-markets.ts', 'app/admin/page.tsx', 'app/admin/events/page.tsx', 'app/api/admin/events/route.ts', 'app/admin/analytics/page.tsx', 'app/admin/nightlife/page.tsx', 'app/admin/scan/orders/page.tsx']) {
    assert.match(fs.readFileSync(path.join(root, f), 'utf8'), /event\.findMany\([\s\S]{0,400}notRecurring/, f)
  }
})

test('every portal action goes through the role check, and staff APIs refuse without one', () => {
  const root = path.resolve(__dirname, '../..')
  const src = fs.readFileSync(path.join(root, 'lib/fiftyfridays/actions.ts'), 'utf8')
  const actions = src.match(/export async function \w+\(f: FormData\)/g) ?? []
  assert.ok(actions.length >= 15)
  assert.equal((src.match(/export async function \w+\(f: FormData\) \{\n  return run\(f, \['\w+'\]/g) ?? []).length, actions.length)
  assert.equal((src.match(/export async function/g) ?? []).length, actions.length)
  assert.match(src, /await work\(await requireCapability\(\.\.\.caps\)\)/)
  for (const f of ['scan', 'export']) assert.match(fs.readFileSync(path.join(root, `app/api/fiftyfridays/${f}/route.ts`), 'utf8'), /const viewer = await currentViewer\(\)\n  if \(!viewer \|\| /)
})

test('bar commission uses the whole bar total by default, as the owner confirmed', () => {
  assert.equal(barCommission(1_200_000, DEFAULT_BAR_TERMS), 180_000)
})
