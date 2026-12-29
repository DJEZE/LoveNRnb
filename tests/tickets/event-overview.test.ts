import './env'
import assert from 'node:assert/strict'
import crypto from 'node:crypto'
import { createRequire } from 'node:module'
import { test } from 'node:test'
import { NextRequest } from 'next/server'
import { lastSevenDays, loadEventOverview, overviewWhen } from '../../lib/admin/event-overview'
import { safeAdminPath } from '../../lib/staff/handoff'
import { getPrisma } from '../../lib/tickets/db'
import { chicagoDay, cleanRef, isBot, recordEventView } from '../../lib/tickets/event-views'
import { createTier, resetDb, serial } from './helpers'

let signedInAs: string | null = null
const load = createRequire(__filename)
const clerkPath = load.resolve('@clerk/nextjs/server')
load.cache[clerkPath] = {
  id: clerkPath, filename: clerkPath, loaded: true, children: [], paths: [], path: '', isPreloading: false, require: load, parent: null,
  exports: { auth: async () => ({ userId: signedInAs }), currentUser: async () => signedInAs && { emailAddresses: [{ emailAddress: signedInAs, verification: { status: 'verified' } }] } },
} as unknown as NodeJS.Module

const UA = 'Mozilla/5.0 (iPhone; CPU iPhone OS 26_0 like Mac OS X) Safari/604.1'

test('views: bots, link names, Central days and safe admin pages', () => {
  assert.equal(isBot(UA), false)
  assert.equal(isBot('LoveNRnB/12 CFNetwork/3826 Darwin/25.0.0'), false)
  for (const ua of ['Googlebot/2.1', 'facebookexternalhit/1.1', 'Mozilla/5.0 HeadlessChrome/1', '', null]) assert.equal(isBot(ua), true, String(ua))
  assert.equal(cleanRef(' Insta Story '), 'insta-story')
  for (const bad of ['', '<b>', 'x'.repeat(61), 5, undefined]) assert.equal(cleanRef(bad), null)
  assert.equal(chicagoDay(new Date('2026-11-22T05:59:00Z')), '2026-11-21')
  assert.deepEqual(lastSevenDays(new Date('2026-11-03T15:00:00Z')), ['2026-10-28', '2026-10-29', '2026-10-30', '2026-10-31', '2026-11-01', '2026-11-02', '2026-11-03'])
  assert.equal(overviewWhen(new Date('2026-11-22T01:00:00Z'), 'America/Chicago'), 'Nov 21, 2026 · 7:00 pm CST')
  for (const ok of ['/admin', '/admin/events/abc', '/admin/events/abc?tab=analytics', '/admin/door-staff?event=abc']) assert.equal(safeAdminPath(ok), ok)
  for (const bad of ['//evil.com', 'https://evil.com', '/admin//evil.com', '/administrator', '/admin/../x', '/admin?next=https://evil.com', '/admin\\evil', null]) assert.equal(safeAdminPath(bad), '/admin', String(bad))
})

serial('views: one visit per visitor in 30 minutes, split by website and app, with link counts', async () => {
  await resetDb()
  const { event } = await createTier()
  const draft = await createTier({ status: 'draft' })
  const now = new Date('2026-11-22T03:00:00Z')
  const view = (over: Partial<Parameters<typeof recordEventView>[0]> = {}) => recordEventView({ slug: event.slug, source: 'web', ip: '1.1.1.1', userAgent: UA, now, ...over })
  assert.equal(await view({ ref: 'instagram' }), true)
  assert.equal(await view({ ref: 'instagram' }), false, 'a refresh is not a new visit')
  assert.equal(await view({ userAgent: 'Googlebot/2.1', ip: '9.9.9.9' }), false)
  assert.equal(await view({ slug: draft.event.slug }), false)
  assert.equal(await view({ slug: 'nope' }), false)
  assert.deepEqual(await Promise.all(['2.2.2.2', '3.3.3.3', '4.4.4.4'].map((ip) => view({ ip, source: 'app' }))), [true, true, true])
  assert.equal(await view({ now: new Date(now.getTime() + 31 * 60_000) }), true)
  const rows = await getPrisma().eventDailyView.findMany()
  assert.deepEqual(rows.map((r) => [r.day, r.views, r.webViews, r.appViews]), [['2026-11-21', 5, 2, 3]])
  assert.deepEqual((await getPrisma().eventTrackingLinkView.findMany()).map((r) => [r.ref, r.views]), [['instagram', 1]])
  let counted = 0
  for (let i = 0; i < 70; i++) if (await view({ ip: '5.5.5.5', userAgent: `${UA} ${i}` })) counted++
  assert.equal(counted, 60, 'one address cannot run the count up')

  const route = await import('../../app/api/events/[slug]/view/route')
  const res = await route.POST(new Request('http://localhost/x', { method: 'POST', body: 'junk' }), { params: Promise.resolve({ slug: event.slug }) })
  assert.deepEqual(await res.json(), { ok: true })
})

serial('overview: admins only, real numbers, and the in-person payments switch', async () => {
  await resetDb()
  const prisma = getPrisma()
  const { event, tier } = await createTier()
  const user = (role: string, eventId: string | null) => prisma.adminUser.create({ data: { email: `${role}-${crypto.randomUUID()}@x.com`, passwordHash: 'disabled:x', role, eventId } })
  const admin = await user('admin', null)
  const staff = await user('door_staff', event.id)
  const route = await import('../../app/api/mobile/admin/events/[id]/overview/route')
  const pay = await import('../../app/api/terminal/payment-intent/route')
  const ctx = (id: string) => ({ params: Promise.resolve({ id }) })
  const get = (id = event.id) => route.GET(new Request('http://localhost/x'), ctx(id))
  const patch = (body: object, id = event.id) => route.PATCH(new Request('http://localhost/x', { method: 'PATCH', body: JSON.stringify(body) }), ctx(id))
  const charge = () => pay.POST(new NextRequest('http://localhost/x', { method: 'POST', body: JSON.stringify({ eventId: event.id, idempotencyKey: 'key-12345678', items: [] }) }))

  signedInAs = null
  assert.equal((await get()).status, 401)
  for (const email of ['fan@example.com', staff.email]) {
    signedInAs = email
    assert.equal((await get()).status, 403)
    assert.equal((await patch({ inPersonPaymentsEnabled: false })).status, 403)
  }
  signedInAs = admin.email
  assert.equal((await get('nope')).status, 404)
  const empty = await (await get()).json()
  const none = { ticketRevenueCents: 0, ticketingFeesCents: 0, taxCents: 0, grossCollectedCents: 0, netRevenueCents: 0 }
  assert.deepEqual(empty.kpis, { ...none, ticketsSold: 0, pageVisits: 0 })
  assert.deepEqual(empty.scans, { scannedCount: 0, totalAdmissions: 0, leftCount: 0 })
  assert.deepEqual(empty.daily.map((d: { views: number; ticketsSold: number }) => d.views + d.ticketsSold), [0, 0, 0, 0, 0, 0, 0])
  assert.equal(empty.event.inPersonPaymentsEnabled, true)
  assert.match(empty.event.url, new RegExp(`/e/${event.slug}$`))

  const now = new Date('2026-11-22T03:00:00Z')
  const order = await prisma.order.create({ data: { publicNumber: 'O1', eventId: event.id, email: 'a@x.com', name: 'A', status: 'partially_refunded', faceCents: 7500, buyerFeeCents: 1500, totalCents: 9000, paidAt: new Date('2026-11-21T04:00:00Z') } })
  await prisma.order.create({ data: { publicNumber: 'O2', eventId: event.id, email: 'b@x.com', name: 'B', status: 'pending', faceCents: 1, totalCents: 5000 } })
  await prisma.refund.create({ data: { orderId: order.id, amountCents: 3000, reason: 'test', source: 'admin', stripeRefundId: 're_1' } })
  const item = await prisma.orderItem.create({ data: { orderId: order.id, ticketTypeId: tier.id, quantity: 3, admits: 1, unitPriceCents: 2500, lineTotalCents: 7500 } })
  for (const status of ['checked_in', 'issued', 'refunded', 'void', 'transferred'] as const) {
    await prisma.ticket.create({ data: { eventId: event.id, orderId: order.id, orderItemId: item.id, ticketTypeId: tier.id, ownerEmail: 'a@x.com', ownerName: 'A', status } })
  }
  await prisma.ticketType.update({ where: { id: tier.id }, data: { soldCount: 2 } })
  await prisma.eventDailyView.createMany({ data: [{ eventId: event.id, day: '2026-11-21', views: 4 }, { eventId: event.id, day: '2026-01-01', views: 10 }] })
  const full = await loadEventOverview(event.id, now)
  assert.deepEqual(full?.kpis, { ticketRevenueCents: 5000, ticketingFeesCents: 1000, taxCents: 0, grossCollectedCents: 6000, netRevenueCents: 6000, ticketsSold: 2, pageVisits: 14 })
  assert.deepEqual(full?.scans, { scannedCount: 1, totalAdmissions: 2, leftCount: 1 })
  assert.deepEqual(full?.daily.slice(-2), [{ day: '2026-11-20', views: 0, ticketsSold: 3 }, { day: '2026-11-21', views: 4, ticketsSold: 0 }])

  assert.equal((await patch({ inPersonPaymentsEnabled: 'no' })).status, 400)
  assert.equal((await patch({ inPersonPaymentsEnabled: false }, 'nope')).status, 404)
  assert.equal((await patch({ inPersonPaymentsEnabled: false })).status, 200)
  const off = await charge()
  assert.deepEqual([off.status, (await off.json()).error], [403, 'In-person payments are turned off for this event'])
  assert.equal((await patch({ inPersonPaymentsEnabled: true })).status, 200)
  assert.notEqual((await charge().catch(() => ({ status: 0 }))).status, 403)
})
