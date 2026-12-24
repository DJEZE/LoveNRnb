import './env'
import assert from 'node:assert/strict'
import { Prisma } from '@prisma/client'
import { memberFor } from '../../lib/fiftyfridays/access'
import { book, decideCelebration, issueStaffEntry, releaseSection, type BookingRequest } from '../../lib/fiftyfridays/booking'
import { reconcileSession } from '../../lib/fiftyfridays/confirm'
import { loadBookings, loadCommissions, promoterStats, sessionReport } from '../../lib/fiftyfridays/reports'
import { runSyncJobs } from '../../lib/fiftyfridays/sync'
import { publicFridays } from '../../lib/fiftyfridays/public'
import { admissionStates, applyTemplate, ensureSessions, loadExperience, loadSessions, sectionStates, sessionByDate, setSessionStatus, updateExperience, updateSession } from '../../lib/fiftyfridays/store'
import { getPrisma } from '../../lib/tickets/db'
import { typeWindowGate } from '../../lib/tickets/entry-gate'
import { markCheckedIn } from '../../lib/tickets/entry'
import { fulfillPaymentIntentSucceeded } from '../../lib/tickets/fulfill'
import { applyChargeRefunded } from '../../lib/tickets/refunds'
import { listPublicEvents } from '../../lib/tickets/catalog'
import { loadMobileEvents } from '../../lib/mobile-events'
import { capturingSender, fakePayments, resetDb, serial } from './helpers'

const NOW = new Date('2027-01-18T18:00:00Z')
const DAY = '2027-01-22'
const db = () => getPrisma()

async function setup(prices: Record<string, number> = {}) {
  await resetDb()
  await db().$executeRawUnsafe('TRUNCATE recurring_experiences, promoters CASCADE')
  await db().$executeRawUnsafe(`INSERT INTO event_hosts (id, slug, name) VALUES ('host_fifty_fridays','fifty-fridays','FIFTY FRIDAYS by Fifty Hospitality') ON CONFLICT DO NOTHING`)
  const exp = (await loadExperience())!
  await updateExperience({ status: 'live', template: { ...exp.template, admissions: exp.template.admissions.map((a) => (prices[a.key] ? { ...a, priceCents: prices[a.key] } : a)) } }, 'owner')
  await ensureSessions(NOW)
  const p = fakePayments()
  const m = capturingSender()
  return { ...p, sender: m.sender, sent: m.sent, deps: { payments: p.payments, sender: m.sender, now: NOW }, session: (await sessionByDate(DAY))! }
}
let n = 0
const req = (o: Partial<BookingRequest>): BookingRequest => ({
  key: `test-booking-key-${++n}-${Math.random().toString(36).slice(2)}`, date: DAY, kind: 'section', firstName: 'Ada', lastName: 'Love', email: `guest${n}@example.com`, phone: '7135550101',
  partySize: 6, terms: true, bottleTerms: true, ...o,
})
const ctx = () => ({ rateSubject: `ip-${++n}` })
type Setup = Awaited<ReturnType<typeof setup>>
async function pay(s: Setup, paymentIntentId: string) {
  const i = s.createdIntents.find((x) => x.id === paymentIntentId)!
  return fulfillPaymentIntentSucceeded({ id: i.id, status: 'succeeded', amount: i.amountCents, currency: 'usd', metadata: i.metadata } as never, { payments: s.payments, sender: s.sender })
}
async function paidSection(s: Setup, code: string, o: Partial<BookingRequest> = {}) {
  const r = await book(req({ section: code, ...o }), ctx(), s.deps)
  assert.ok(r.ok && r.state === 'pay', JSON.stringify(r))
  await pay(s, r.paymentIntentId)
  return r
}
const statusOf = async (s: Setup, code: string, now = NOW) => (await sectionStates(s.session.id, now)).find((x) => x.code === code)!.status
async function promoter(code: string) {
  const id = `prom_${code}`
  await db().$executeRaw(Prisma.sql`INSERT INTO promoters (id, code, name, section_commission_bps) VALUES (${id}, ${code}, ${code.toUpperCase()}, 10000)`)
  await db().$executeRaw(Prisma.sql`INSERT INTO experience_members (id, experience_id, role, email, name, promoter_id) VALUES (${`m_${code}`}, 'exp_fifty_fridays', 'promoter', ${`${code}@team.com`}, ${code.toUpperCase()}, ${id})`)
  return id
}

serial('schedule: runs at the same moment make each Friday once, and no Friday shows in public or app lists', async () => {
  await setup()
  await db().$executeRawUnsafe('TRUNCATE events, experience_sessions CASCADE')
  await Promise.all([1, 2, 3, 4].map(() => ensureSessions(NOW)))
  const sessions = await loadSessions()
  assert.equal(sessions.length, 4)
  assert.equal(new Set(sessions.map((s) => s.date)).size, 4)
  assert.equal(await db().event.count(), 4)
  assert.deepEqual((await ensureSessions(NOW)).created, [])
  assert.deepEqual((await ensureSessions(new Date('2027-01-24T18:00:00Z'))).created, ['2027-02-19'])
  for (const s of sessions) assert.equal((await sectionStates(s.id)).length, 32)
  assert.deepEqual(await listPublicEvents(NOW), [])
  assert.deepEqual(await loadMobileEvents('https://x.test'), [])
})

serial('draft sells nothing; pausing stops new Fridays; unpriced tickets do not exist', async () => {
  const s = await setup()
  assert.deepEqual((await admissionStates(s.session.id, NOW)).map((a) => a.key), ['ladies', 'guestlist', 'comp'])
  await updateExperience({ status: 'draft', paused: true }, 'owner')
  const r = await book(req({ kind: 'ladies_rsvp' }), ctx(), s.deps)
  assert.ok(!r.ok && r.status === 404)
  assert.deepEqual((await ensureSessions(new Date('2027-02-10T18:00:00Z'))).created, [])
  assert.equal(await db().event.count({ where: { status: 'draft' } }), 4)
})

serial('double booking: ten buyers race for one section, exactly one gets it, and only that Friday is affected', async () => {
  const s = await setup()
  const results = await Promise.all(Array.from({ length: 10 }, () => book(req({ section: '5' }), ctx(), s.deps)))
  const won = results.filter((r) => r.ok)
  assert.equal(won.length, 1)
  for (const r of results) if (!r.ok) assert.match(r.error, /just taken/)
  assert.equal(await statusOf(s, '5'), 'pending_payment')
  const other = (await sessionByDate('2027-01-29'))!
  assert.equal((await sectionStates(other.id, NOW)).find((x) => x.code === '5')!.status, 'available')
})

serial('payment: one reservation however many webhooks arrive, $100 fee at the existing price rules, one QR', async () => {
  const s = await setup()
  const r = await book(req({ section: 'S1', partySize: 10 }), ctx(), s.deps)
  assert.ok(r.ok && r.state === 'pay')
  assert.equal(r.amountCents, 11_875)
  await Promise.all([1, 2, 3].map(() => pay(s, r.paymentIntentId)))
  await pay(s, r.paymentIntentId)
  assert.equal(await db().order.count(), 1)
  assert.equal(await db().ticket.count(), 1)
  const [b, ...more] = await loadBookings(s.session.id)
  assert.equal(more.length, 0)
  assert.deepEqual([b.status, b.section, b.party, b.faceCents, b.bottles], ['confirmed', 'S1', 10, 10_000, 5])
  assert.equal(await statusOf(s, 'S1'), 'reserved')
  assert.match(s.sent[0].html, /Section S1 · 5 bottle minimum/)
  assert.match(s.sent[0].html, /FIFTY FRIDAYS by Fifty Hospitality/)
})

serial('abandoned checkout frees the section after 15 minutes; a late payment for a retaken section is refunded', async () => {
  const s = await setup()
  const first = await book(req({ section: '9' }), ctx(), s.deps)
  assert.ok(first.ok && first.state === 'pay')
  const later = new Date(NOW.getTime() + 16 * 60_000)
  assert.equal(await statusOf(s, '9', later), 'available')
  const second = await book(req({ section: '9' }), ctx(), { ...s.deps, now: later })
  assert.ok(second.ok && second.state === 'pay', JSON.stringify(second))
  await pay(s, second.paymentIntentId)
  assert.equal((await pay(s, first.paymentIntentId)).kind, 'oversell')
  assert.equal(s.refunds.length, 1)
  assert.equal((await loadBookings(s.session.id)).filter((b) => b.section === '9').length, 1)
})

serial('the same person retrying keeps their own hold instead of being told it is taken', async () => {
  const s = await setup()
  const q = req({ section: '7' })
  const a = await book(q, ctx(), s.deps)
  const b = await book(q, ctx(), s.deps)
  assert.ok(a.ok && b.ok && a.state === 'pay' && b.state === 'pay')
  assert.equal(a.paymentIntentId, b.paymentIntentId)
})

serial('server checks: terms, bottle terms, party size, blocked section, wrong price, canceled Friday', async () => {
  const s = await setup()
  await updateSession(s.session, { ...s.session.settings, blockedSections: ['1'] }, 'owner')
  for (const [o, error] of [
    [{ section: '2', terms: false }, /Agree/], [{ section: '2', bottleTerms: false }, /2 bottle minimum/], [{ section: '2', partySize: 11 }, /up to 10/],
    [{ section: '1' }, /Pick a section/], [{ section: 'Z9' }, /Pick a section/], [{ kind: 'admission', admissionKey: 'ladies' }, /not on sale/], [{ kind: 'admission', admissionKey: 'comp' }, /not on sale/],
  ] as [Partial<BookingRequest>, RegExp][]) {
    const r = await book(req(o), ctx(), s.deps)
    assert.ok(!r.ok, JSON.stringify(o)); assert.match(r.error, error)
  }
  assert.equal((await sectionStates((await sessionByDate('2027-01-29'))!.id, NOW))[0].status, 'available')
  await setSessionStatus(s.session, 'canceled', 'owner')
  const r = await book(req({ section: '2' }), ctx(), s.deps)
  assert.ok(!r.ok && r.status === 404)
})

serial('ladies RSVP: one per person, valid through 11:30 PM Houston, refused at 11:31, single use, then converts to paid', async () => {
  const s = await setup({ ga: 2000 })
  const r = await book(req({ kind: 'ladies_rsvp', email: 'ada@example.com' }), ctx(), s.deps)
  assert.ok(r.ok && r.state === 'confirmed')
  const again = await book(req({ kind: 'ladies_rsvp', email: 'ada@example.com' }), ctx(), s.deps)
  assert.ok(!again.ok)
  const ticket = await db().ticket.findFirstOrThrow()
  const gate = (iso: string) => typeWindowGate({ ticketId: ticket.id, scannedBy: 'door', isAdmin: true, override: true, reason: 'x', now: new Date(iso) })
  assert.equal((await gate('2027-01-23T05:30:59Z')).ok, true)
  const late = await gate('2027-01-23T05:31:00Z')
  assert.ok(!late.ok && /Paid admission is required/.test(late.message) && !late.canOverride)
  const closed = await book(req({ kind: 'ladies_rsvp' }), ctx(), { ...s.deps, now: new Date('2027-01-23T05:31:00Z') })
  assert.ok(!closed.ok && /closed/.test(closed.error))
  const paid = await book(req({ kind: 'admission', admissionKey: 'ga', email: 'ada@example.com' }), ctx(), { ...s.deps, now: new Date('2027-01-23T05:35:00Z') })
  assert.ok(paid.ok && paid.state === 'pay' && paid.amountCents === 2349, JSON.stringify(paid))
  await pay(s, paid.paymentIntentId)
  assert.deepEqual((await loadBookings(s.session.id)).map((b) => `${b.kind}:${b.status}`).sort(), ['admission:confirmed', 'ladies_rsvp:converted'])
  const claim = () => markCheckedIn({ ticketId: ticket.id, tokenVersion: 1, checkedInBy: 'door' })
  assert.deepEqual((await Promise.all([claim(), claim(), claim()])).filter(Boolean).length, 1)
})

serial('celebration: fee waived, minimum kept, only eligible sections, holds the section while waiting, one of approve or decline', async () => {
  const s = await setup()
  const party = (o: Partial<BookingRequest>) => book(req({ kind: 'celebration', occasion: 'Birthday', ...o }), ctx(), s.deps)
  const orange = await party({ section: '9' })
  assert.ok(!orange.ok && /reservation fee/.test(orange.error))
  const none = await party({ section: '3', occasion: 'Tuesday' })
  assert.ok(!none.ok)
  const both = await Promise.all([party({ section: '3' }), party({ section: '3' })])
  assert.equal(both.filter((r) => r.ok).length, 1)
  assert.equal(await statusOf(s, '3'), 'pending_approval')
  const paid = await book(req({ section: '3' }), ctx(), s.deps)
  assert.ok(!paid.ok)
  const [b] = await loadBookings(s.session.id)
  const ok = await Promise.all([decideCelebration(s.session, b.id, true, 'owner', s.deps), decideCelebration(s.session, b.id, true, 'owner', s.deps)])
  assert.ok(ok.some((r) => r.ok))
  assert.equal(await db().order.count(), 1)
  assert.equal(await statusOf(s, '3'), 'complimentary')
  const [done] = await loadBookings(s.session.id)
  assert.deepEqual([done.status, done.faceCents, done.bottles], ['confirmed', 0, 2])
  const next = await party({ section: '4' })
  assert.ok(next.ok)
  await decideCelebration(s.session, (await loadBookings(s.session.id))[0].id, false, 'owner', s.deps)
  assert.equal(await statusOf(s, '4'), 'available')
})

serial('celebration weekly limit holds under a race', async () => {
  const s = await setup()
  await updateSession(s.session, { ...s.session.settings, celebration: { ...s.session.settings.celebration, weeklyLimit: 2 } }, 'owner')
  const r = await Promise.all(['1', '2', '3', '4', '5'].map((section) => book(req({ kind: 'celebration', occasion: 'Graduation', section }), ctx(), s.deps)))
  assert.equal(r.filter((x) => x.ok).length, 2)
})

serial('promoters: 100% of paid section fees only, no payment step can change it, refunds reverse it, others cannot see it', async () => {
  const s = await setup({ ga: 2000 })
  const a = await promoter('tony')
  const other = await promoter('kim')
  await paidSection(s, '11', { promoterCode: 'TONY' })
  await book(req({ kind: 'ladies_rsvp', promoterCode: 'tony' }), ctx(), s.deps)
  const ga = await book(req({ kind: 'admission', admissionKey: 'ga', promoterCode: 'tony' }), ctx(), s.deps)
  assert.ok(ga.ok && ga.state === 'pay'); await pay(s, ga.paymentIntentId)
  const cel = await book(req({ kind: 'celebration', occasion: 'Birthday', section: '2', promoterCode: 'tony' }), ctx(), s.deps)
  assert.ok(cel.ok)
  await paidSection(s, '12', { promoterCode: 'nobody' })
  assert.deepEqual((await loadCommissions()).map((c) => [c.promoterId, c.amountCents, c.status]), [[a, 10_000, 'pending']])
  assert.deepEqual(await loadCommissions(other), [])
  assert.deepEqual(await loadBookings(s.session.id, { promoterId: other }), [])
  const [mine] = await promoterStats(s.session.id, a)
  assert.deepEqual([mine.sections, mine.rsvps, mine.celebrations, mine.pending], [1, 1, 1, 10_000])
  await reconcileSession(s.session.id, new Date('2027-01-23T09:00:00Z'))
  assert.equal((await loadCommissions(a))[0].status, 'earned')
  const order = await db().order.findFirstOrThrow({ where: { items: { some: { ticketType: { name: { startsWith: 'Section 11 ' } } } } } })
  await applyChargeRefunded({ id: 'ch_1', payment_intent: order.stripePaymentIntentId, amount_refunded: order.totalCents, refunds: [{ id: 're_1', amount: order.totalCents, status: 'succeeded' }] } as never)
  await reconcileSession(s.session.id, NOW)
  assert.equal((await loadCommissions(a))[0].status, 'reversed')
  assert.equal(await statusOf(s, '11'), 'available')
  await paidSection(s, '11')
  assert.equal(await statusOf(s, '11'), 'reserved')
})

serial('partial refund shrinks the commission', async () => {
  const s = await setup()
  await promoter('tony')
  await paidSection(s, '11', { promoterCode: 'tony' })
  const order = await db().order.findFirstOrThrow()
  await applyChargeRefunded({ id: 'ch_2', payment_intent: order.stripePaymentIntentId, amount_refunded: 4000, refunds: [{ id: 're_2', amount: 4000, status: 'succeeded' }] } as never)
  await reconcileSession(s.session.id, NOW)
  assert.deepEqual((await loadCommissions()).map((c) => [c.amountCents, c.status]), [[6000, 'pending']])
})

serial('editing one Friday leaves the others and existing bookings alone; the template only shapes new Fridays', async () => {
  const s = await setup()
  await paidSection(s, '10')
  await book(req({ kind: 'ladies_rsvp' }), ctx(), s.deps)
  const set = (o: object) => updateSession(s.session, { ...s.session.settings, ...o }, 'owner')
  await set({ sectionFeeCents: 20_000, sectionGuests: 8 })
  const after = await sectionStates(s.session.id, NOW)
  assert.deepEqual([after.find((x) => x.code === '10')!.feeCents, after.find((x) => x.code === '10')!.guests], [10_000, 10])
  assert.equal(after.find((x) => x.code === '1')!.feeCents, 20_000)
  const next = (await sessionByDate('2027-01-29'))!
  assert.ok((await sectionStates(next.id, NOW)).every((x) => x.feeCents === 10_000))
  await assert.rejects(set({ blockedSections: ['10'] }), /reserved/)
  const adm = (o: object) => set({ admissions: s.session.settings.admissions.map((a) => (a.key === 'ladies' ? { ...a, ...o } : a)) })
  await assert.rejects(adm({ validUntil: '23:00' }), /only be moved later/)
  await assert.rejects(adm({ cap: 0 }), /already claimed/)
  await adm({ validUntil: '23:45' })
  const exp = (await loadExperience())!
  await updateExperience({ template: { ...exp.template, sectionFeeCents: 15_000 } }, 'owner')
  assert.equal((await sectionStates(next.id, NOW))[0].feeCents, 10_000)
  await ensureSessions(new Date('2027-01-24T18:00:00Z'))
  assert.equal((await sectionStates((await sessionByDate('2027-02-19'))!.id))[0].feeCents, 15_000)
})

serial('release: a no-show section goes back on sale and its QR stops working', async () => {
  const s = await setup()
  await paidSection(s, '20')
  const [b] = await loadBookings(s.session.id)
  assert.ok((await releaseSection(s.session, b.id, 'owner')).ok)
  assert.equal((await db().ticket.findFirstOrThrow()).status, 'void')
  assert.equal(await statusOf(s, '20'), 'available')
  assert.equal((await releaseSection(s.session, b.id, 'owner')).ok, false)
  await paidSection(s, '20')
})

serial('guestlist: once per person, counted against its own limit, credited to the promoter', async () => {
  const s = await setup()
  const id = await promoter('tony')
  const add = (email: string) => issueStaffEntry(s.session, { kind: 'guestlist', name: 'Zed Guest', email, phone: null, promoterId: id, actor: 'tony' }, s.deps)
  assert.equal((await Promise.all([add('z@x.com'), add('z@x.com')])).filter((r) => r.ok).length, 1)
  assert.equal((await loadBookings(s.session.id, { promoterId: id })).length, 1)
})

serial('an order bought in the LoveNRnB app is recorded with no consent assumed', async () => {
  const s = await setup()
  const { createEmbeddedPayment } = await import('../../lib/tickets/embedded-payment')
  const t = (await sectionStates(s.session.id, NOW)).find((x) => x.code === '21')!
  const r = await createEmbeddedPayment({ items: [{ ticketTypeId: t.ticketTypeId, quantity: 1 }], firstName: 'App', lastName: 'User', email: 'app@example.com', phone: '7135550101', gender: 'FEMALE', idempotencyKey: 'mobile-key-123456', rateSubject: 'app' }, s.deps)
  assert.ok(r.ok, JSON.stringify(r)); await pay(s, r.paymentIntentId)
  const [b] = await loadBookings(s.session.id)
  assert.deepEqual([b.section, b.kind, b.status], ['21', 'section', 'confirmed'])
  const [c] = await db().$queryRaw<{ email_consent: boolean; sms_consent: boolean }[]>(Prisma.sql`SELECT email_consent, sms_consent FROM experience_bookings`)
  assert.deepEqual(c, { email_consent: false, sms_consent: false })
})

serial('marketing queue: a Brevo outage never touches the booking, is retried, and never sent twice', async () => {
  const s = await setup()
  await paidSection(s, '22', { emailConsent: true })
  await paidSection(s, '23')
  process.env.BREVO_API_KEY = 'test'
  let up = false; let posts = 0
  const f = (async (_u: string, i?: RequestInit) => { if (!up) return new Response('', { status: 503 }); if (i?.method === 'POST') { posts += 1; return new Response(null, { status: 204 }) } return new Response('', { status: 404 }) }) as unknown as typeof fetch
  const laylo = (async () => ({ ok: true })) as never
  try {
    const first = await runSyncJobs(50, f, laylo)
    assert.deepEqual(first, { done: 1, skipped: 2, retry: 1, failed: 0 })
    assert.equal((await loadBookings(s.session.id)).length, 2)
    up = true
    await db().$executeRawUnsafe(`UPDATE marketing_sync_jobs SET next_attempt_at = now() - interval '1 minute' WHERE status = 'pending'`)
    await Promise.all([runSyncJobs(50, f, laylo), runSyncJobs(50, f, laylo)])
    assert.equal(posts, 1)
  } finally { delete process.env.BREVO_API_KEY }
})

serial('weekly report separates admission, section fees, commission owed and unreported bar sales', async () => {
  const s = await setup({ ga: 2000 })
  await promoter('tony')
  await paidSection(s, '1', { promoterCode: 'tony' })
  await paidSection(s, '2')
  const ga = await book(req({ kind: 'admission', admissionKey: 'ga', quantity: 2 }), ctx(), s.deps)
  assert.ok(ga.ok && ga.state === 'pay'); await pay(s, ga.paymentIntentId)
  await book(req({ kind: 'ladies_rsvp' }), ctx(), s.deps)
  const r = await sessionReport(s.session, NOW)
  assert.deepEqual([r.paidSections, r.paidTickets, r.ladiesRsvps, r.availableSections], [2, 2, 1, 29])
  assert.deepEqual([r.admissionCents, r.sectionFeesCents, r.owedCents, r.pnl.retainedSectionCents, r.pnl.barCommissionCents], [4000, 20_000, 10_000, 10_000, null])
  assert.equal(r.sectionGuests, 12)
})

serial('team login: a verified email claims the invite once, and a deactivated member is out', async () => {
  await setup()
  await promoter('tony')
  assert.equal(await memberFor({ userId: 'u1', emails: ['nobody@x.com'] }), null)
  assert.equal((await memberFor({ userId: 'u1', emails: ['TONY@team.com'] }))?.role, 'promoter')
  assert.equal(await memberFor({ userId: 'u2', emails: ['tony@team.com'] }), null)
  await db().$executeRawUnsafe(`UPDATE experience_members SET active = false`)
  assert.equal(await memberFor({ userId: 'u1', emails: ['tony@team.com'] }), null)
})

serial('a crash between ticket and booking record is repaired with the same guest, consent and promoter', async () => {
  const s = await setup()
  const id = await promoter('tony')
  await book(req({ kind: 'ladies_rsvp', promoterCode: 'tony', emailConsent: true }), ctx(), s.deps)
  await paidSection(s, '8', { promoterCode: 'tony' })
  await db().$executeRawUnsafe(`DELETE FROM promoter_commissions; `)
  await db().$executeRawUnsafe(`UPDATE experience_bookings SET order_id = NULL, status = 'pending_payment'`)
  await reconcileSession(s.session.id, NOW)
  const rows = await loadBookings(s.session.id)
  assert.deepEqual(rows.map((r) => [r.kind, r.status, r.promoterId]).sort(), [['ladies_rsvp', 'confirmed', id], ['section', 'confirmed', id]])
  assert.equal((await loadCommissions(id)).length, 1)
})

serial('a template change reaches scheduled Fridays when asked, but not ones edited on their own or their reserved sections', async () => {
  const s = await setup()
  await paidSection(s, '8', {})
  const all = await loadSessions()
  await updateSession(all[1], { ...all[1].settings, title: 'Guest DJ' }, 'owner')
  const before = (await loadExperience())!.template
  const after = { ...before, sectionFeeCents: 15_000, admissions: before.admissions.map((a) => (a.key === 'ga' ? { ...a, priceCents: 1000 } : a)) }
  await updateExperience({ template: after }, 'owner')
  const r = await applyTemplate(before, after, 'owner', NOW)
  assert.deepEqual(r.skipped, [all[1].date])
  assert.equal(r.changed.length, all.length - 1)
  const ga = (await admissionStates(all[0].id, NOW)).find((a) => a.key === 'ga')
  assert.equal(ga?.priceCents, 1000)
  assert.equal(ga?.active, true)
  assert.ok(!(await admissionStates(all[0].id, NOW)).some((a) => ['early', 'late', 'occasion'].includes(a.key)))
  assert.equal((await admissionStates(all[1].id, NOW)).some((a) => a.key === 'ga'), false)
  const sections = await sectionStates(all[0].id, NOW)
  assert.equal(sections.find((x) => x.code === '8')?.feeCents, 10_000)
  assert.equal(sections.find((x) => x.code === '9')?.feeCents, 15_000)
  assert.deepEqual(await applyTemplate(before, after, 'owner', NOW), { changed: [], skipped: [all[1].date] })
})

serial('only the Fridays in the window are shown or bookable; one made earlier waits for its turn', async () => {
  const s = await setup()
  await updateExperience({ bookingWeeks: 8 }, 'owner')
  await ensureSessions(NOW)
  await updateExperience({ bookingWeeks: 4 }, 'owner')
  assert.equal((await loadSessions()).length, 8)
  assert.deepEqual((await publicFridays(NOW)).fridays.map((f) => f.date), ['2027-01-22', '2027-01-29', '2027-02-05', '2027-02-12'])
  const early = await book(req({ kind: 'ladies_rsvp', date: '2027-02-19' }), ctx(), s.deps)
  assert.ok(!early.ok && early.status === 404)
  const later = new Date('2027-01-24T18:00:00Z')
  assert.equal((await publicFridays(later)).fridays.at(-1)?.date, '2027-02-19')
  assert.ok((await book(req({ kind: 'ladies_rsvp', date: '2027-02-19' }), ctx(), { ...s.deps, now: later })).ok)
})

serial("the owner's section never sells, on new Fridays or ones made before the rule", async () => {
  const s = await setup()
  const active = async () => (await db().$queryRaw<{ n: bigint }[]>(Prisma.sql`SELECT COUNT(*) AS n FROM session_sections s JOIN ticket_types t ON t.id = s.ticket_type_id WHERE s.code = 'S5' AND (t.is_active OR NOT s.blocked)`))[0].n
  assert.equal(Number(await active()), 0)
  await db().$executeRawUnsafe(`UPDATE ticket_types SET is_active = true WHERE id IN (SELECT ticket_type_id FROM session_sections WHERE code = 'S5')`)
  await db().$executeRawUnsafe(`UPDATE session_sections SET blocked = false WHERE code = 'S5'`)
  assert.equal(await statusOf(s, 'S5'), 'blocked')
  for (const kind of ['section', 'celebration'] as const) assert.equal((await book(req({ kind, section: 'S5', occasion: 'Birthday' }), ctx(), s.deps)).ok, false)
  await ensureSessions(NOW)
  assert.equal(Number(await active()), 0)
  await updateSession(s.session, { ...s.session.settings, blockedSections: [] }, 'owner')
  assert.equal(Number(await active()), 0)
  assert.equal((await sectionStates(s.session.id, NOW)).filter((x) => x.status === 'available').length, 31)
})

serial('a ticket type dropped from the lineup comes off sale on Fridays already made', async () => {
  const s = await setup({ ga: 1000 })
  await db().$executeRawUnsafe(`UPDATE session_admissions SET key = 'late' WHERE key = 'ga'`)
  await ensureSessions(NOW)
  const rows = await admissionStates(s.session.id, NOW)
  assert.equal(rows.find((a) => a.key === 'late')?.active, false)
  assert.equal(rows.find((a) => a.key === 'ladies')?.active, true)
  assert.equal((await book(req({ kind: 'admission', admissionKey: 'late' }), ctx(), s.deps)).ok, false)
  assert.ok(!s.session.settings.admissions.some((a) => a.key === 'late' || a.key === 'occasion'))
})
