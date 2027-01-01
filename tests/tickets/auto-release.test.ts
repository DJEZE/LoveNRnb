import './env'
import assert from 'node:assert/strict'
import crypto from 'node:crypto'
import { readFileSync } from 'node:fs'
import path from 'node:path'
import test from 'node:test'
import { NextRequest } from 'next/server'
import type { Prisma } from '@prisma/client'
import { POST as createTicketType } from '../../app/api/admin/ticket-types/route'
import { PATCH as patchTicketType } from '../../app/api/admin/ticket-types/[id]/route'
import { POST as duplicateEvent } from '../../app/api/admin/events/[id]/duplicate/route'
import { GET as releaseCron } from '../../app/api/cron/release-tickets/route'
import { POST as postPromo } from '../../app/api/tickets/promo-code/route'
import { POST as postQuote } from '../../app/api/tickets/quote/route'
import { buildSections } from '../../lib/mobile-sheet'
import { freshAt, loadAutoReleaseIds, nextChangeAt, recentlyReleasedSlugs, saveAutoRelease } from '../../lib/tickets/auto-release'
import { getPublicEventBySlug, listPublicEvents } from '../../lib/tickets/catalog'
import { createTicketCheckout } from '../../lib/tickets/checkout'
import { reserveMultiHolds } from '../../lib/tickets/checkout-multi'
import { getPrisma } from '../../lib/tickets/db'
import { buyOffer, publicFromCents } from '../../lib/tickets/offer'
import { createTier, fakePayments, resetDb, serial } from './helpers'

// DJEZE & Friends: GA TIER 1 ends and GA TIER 2 is released at 12:00 AM Central on January 3, 2027.
const RELEASE = new Date('2027-01-03T06:00:00.000Z')
const ENDS = new Date('2027-01-05T06:00:00.000Z')
const before = new Date(RELEASE.getTime() - 1)
const after = new Date(RELEASE.getTime() + 60_000)
const buyer = { name: 'Sample Buyer', email: 'buyer@example.com', phone: '7135550100', firstName: 'Sample', lastName: 'Buyer', gender: 'FEMALE' as const }

async function scene(tier2: Partial<Prisma.TicketTypeUncheckedCreateInput> = {}, autoRelease = true) {
  await resetDb()
  const prisma = getPrisma()
  const { event, tier: tier1 } = await createTier({ priceCents: 1000, slug: 'djeze-and-friends' })
  await prisma.ticketType.update({ where: { id: tier1.id }, data: { name: 'GA TIER 1', saleEndsAt: RELEASE } })
  const next = await prisma.ticketType.create({
    data: {
      eventId: event.id, name: 'GA TIER 2', kind: 'ga', priceCents: 1500, inventoryCap: 20, admits: 1, maxPerOrder: 8, sortOrder: 1,
      visibility: 'hidden', scheduledReleaseAt: RELEASE, saleStartsAt: RELEASE, saleEndsAt: ENDS, releasesAfterTypeId: tier1.id, ...tier2,
    },
  })
  if (autoRelease) await saveAutoRelease(prisma, next.id, true)
  return { prisma, event, tier1, tier2: next }
}

/** What a guest gets everywhere at one moment: website page, event list, app sheet, and both checkouts. */
async function seen(slug: string, ticketTypeId: string, now: Date) {
  const page = (await getPublicEventBySlug(slug, now))!
  const list = (await listPublicEvents(now)).find((event) => event.slug === slug)!
  const app = buildSections(page).sections.flatMap((section) => section.tiers.map((tier) => tier.id))
  const key = () => `k_${crypto.randomUUID()}`
  const multi = await reserveMultiHolds({ ...buyer, items: [{ ticketTypeId, quantity: 1 }], idempotencyKey: key(), rateSubject: key() }, now)
  const single = await createTicketCheckout({ ...buyer, ticketTypeId, quantity: 1, idempotencyKey: key(), rateSubject: key() }, { now, payments: fakePayments().payments })
  await getPrisma().inventoryHold.deleteMany({ where: { ticketTypeId } })
  const status = (result: { ok: boolean; status?: number }) => (result.ok ? 200 : result.status)
  const tier = page.tiers.find((item) => item.id === ticketTypeId)
  return {
    page, tier,
    page_: !!tier, list: list.tiers.some((item) => item.id === ticketTypeId), app: app.includes(ticketTypeId),
    leaks: JSON.stringify([page, list]).includes(ticketTypeId),
    multi: status(multi), single: status(single),
  }
}
const places = (s: Awaited<ReturnType<typeof seen>>) => ({ page: s.page_, list: s.list, app: s.app, leaks: s.leaks, multi: s.multi, single: s.single })
const HIDDEN = { page: false, list: false, app: false, leaks: false, multi: 404, single: 404 }
const SELLING = { page: true, list: true, app: true, leaks: true, multi: 200, single: 200 }

serial('before the release nothing about the tier is public, and it cannot be bought with its id', async () => {
  const { event, tier2 } = await scene()
  const s = await seen(event.slug, tier2.id, before)
  assert.deepEqual(places(s), HIDDEN)
  assert.doesNotMatch(JSON.stringify(s.page), /GA TIER 2|scheduledRelease|autoRelease|changesAt/)
  assert.equal(publicFromCents(s.page.tiers), 1319)
})

serial('exactly at the release it shows as public, sets the starting price, and sells', async () => {
  const { event, tier1, tier2 } = await scene()
  const s = await seen(event.slug, tier2.id, RELEASE)
  assert.deepEqual(places(s), SELLING)
  assert.equal(s.tier!.visibility, 'public')
  assert.equal(s.tier!.onSale, true)
  assert.equal(s.tier!.priceCents, 1500)
  assert.equal(s.page.tiers.find((tier) => tier.id === tier1.id)!.reason, 'Sale ended')
  const offer = buyOffer({ salesMode: s.page.salesMode, tiers: s.page.tiers, fromCents: publicFromCents(s.page.tiers) })
  assert.equal(offer.enabled, true)
  assert.match(offer.label, /^Buy tickets from/)
})

serial('released but before its own sale start, it shows and cannot be bought', async () => {
  const { event, tier2 } = await scene({ saleStartsAt: new Date(RELEASE.getTime() + 3_600_000) })
  const s = await seen(event.slug, tier2.id, after)
  assert.deepEqual(places(s), { ...SELLING, multi: 409, single: 409 })
  assert.match(s.tier!.reason!, /^Sale starts/)
})

serial('after its sale ends it cannot be bought', async () => {
  const { event, tier2 } = await scene()
  const s = await seen(event.slug, tier2.id, ENDS)
  assert.equal(s.tier!.onSale, false)
  assert.equal(s.tier!.reason, 'Sale ended')
  assert.deepEqual([s.multi, s.single], [409, 409])
})

serial('the previous tier selling out early does not open the next one', async () => {
  const { prisma, event, tier1, tier2 } = await scene()
  await prisma.ticketType.update({ where: { id: tier1.id }, data: { soldCount: 10, inventoryCap: 10 } })
  const s = await seen(event.slug, tier2.id, before)
  assert.deepEqual(places(s), HIDDEN)
  assert.equal(s.page.tiers.find((tier) => tier.id === tier1.id)!.reason, 'Sold out')
  assert.deepEqual(places(await seen(event.slug, tier2.id, RELEASE)), SELLING)
})

serial('a hidden tier nobody opted in stays hidden, even with a past release time (LADIES BOGO)', async () => {
  const { event, tier2 } = await scene({}, false)
  assert.deepEqual(places(await seen(event.slug, tier2.id, after)), HIDDEN)
  const unscheduled = await scene({ scheduledReleaseAt: null })
  assert.deepEqual(places(await seen(unscheduled.event.slug, unscheduled.tier2.id, after)), HIDDEN)
})

serial('comp, door, staff, presale, inactive, free and access code tiers never release, even if flagged', async () => {
  for (const data of [{ kind: 'comp' }, { kind: 'door' }, { kind: 'staff' }, { presaleOnly: true }, { isActive: false }, { priceCents: 0 }, { accessCode: 'VIP' }] as const) {
    const { event, tier2 } = await scene(data)
    assert.deepEqual(places(await seen(event.slug, tier2.id, after)), HIDDEN, JSON.stringify(data))
  }
  const { event, tier2 } = await scene({ visibility: 'access_code', accessCode: 'VIP' })
  const page = (await getPublicEventBySlug(event.slug, after))!
  assert.equal(page.tiers.find((tier) => tier.id === tier2.id)!.visibility, 'access_code')
  assert.equal(buildSections(page).sections.flatMap((section) => section.tiers).some((tier) => tier.id === tier2.id), false)
})

const post = (url: string, body: unknown) => new NextRequest(`http://localhost${url}`, { method: 'POST', body: JSON.stringify(body) })

serial('quotes and promo codes refuse the tier until it is released, and price it the same as always after', async () => {
  const hour = 3_600_000
  for (const [releaseAt, status] of [[new Date(Date.now() + hour), 404], [new Date(Date.now() - hour), 200]] as const) {
    const { prisma, event, tier2 } = await scene({ scheduledReleaseAt: releaseAt, saleStartsAt: releaseAt, priceCents: 2000 })
    await prisma.promoCode.create({ data: { eventId: event.id, code: 'SAVE', discountType: 'percent', discountValue: 10 } })
    const items = [{ ticketTypeId: tier2.id, quantity: 1 }]
    const quote = await postQuote(post('/api/tickets/quote', { items }))
    assert.equal(quote.status, status)
    if (status === 200) assert.equal((await quote.json()).totalCents, 2349)
    assert.equal((await postPromo(post('/api/tickets/promo-code', { eventId: event.id, code: 'SAVE', items }))).status, status)
    await prisma.promoCode.deleteMany({ where: { eventId: event.id } })
  }
})

const TOKEN = crypto.randomBytes(32).toString('hex')
async function admin(method: 'POST' | 'PATCH', id: string | null, body: unknown) {
  process.env.EVENT_MANAGER_API_TOKEN = TOKEN
  const req = new NextRequest('http://localhost/api/admin/ticket-types', { method, headers: { authorization: `Bearer ${TOKEN}` }, body: JSON.stringify(body) })
  try {
    return await (id ? patchTicketType(req, { params: Promise.resolve({ id }) }) : createTicketType(req))
  } catch (error) {
    // Outside a running Next server the page refresh at the very end has nothing to refresh.
    if (error instanceof Error && /static generation store/.test(error.message)) return null
    throw error
  }
}

serial('pressing Hide on a released tier hides it for good, and Show brings it back', async () => {
  const { prisma, event, tier2 } = await scene()
  assert.deepEqual(places(await seen(event.slug, tier2.id, after)), SELLING)
  await admin('PATCH', tier2.id, { visibility: 'hidden' })
  assert.equal((await loadAutoReleaseIds(prisma, [tier2.id])).size, 0)
  assert.deepEqual(places(await seen(event.slug, tier2.id, after)), HIDDEN)
  assert.deepEqual(places(await seen(event.slug, tier2.id, new Date(ENDS.getTime() - 1))), HIDDEN)
  const row = await prisma.ticketType.findUniqueOrThrow({ where: { id: tier2.id } })
  assert.deepEqual([row.scheduledReleaseAt, row.saleStartsAt, row.saleEndsAt, row.priceCents, row.inventoryCap], [RELEASE, RELEASE, ENDS, 1500, 20])
  await admin('PATCH', tier2.id, { visibility: 'public' })
  assert.deepEqual(places(await seen(event.slug, tier2.id, after)), SELLING)
  await admin('PATCH', tier2.id, { visibility: 'hidden' })
  assert.deepEqual(places(await seen(event.slug, tier2.id, after)), HIDDEN)
})

serial('an unrelated edit keeps the schedule, and an admin can opt a tier in or out', async () => {
  const { prisma, event, tier2 } = await scene()
  const on = async () => (await loadAutoReleaseIds(prisma, [tier2.id])).has(tier2.id)
  await admin('PATCH', tier2.id, { maxPerOrder: 4 })
  assert.equal(await on(), true)
  await admin('PATCH', tier2.id, { autoRelease: false })
  assert.equal(await on(), false)
  await admin('PATCH', tier2.id, { autoRelease: true })
  assert.equal(await on(), true)
  const bad = async (body: Record<string, unknown>) => assert.equal((await admin('PATCH', tier2.id, { ...body, autoRelease: true }))?.status, 400, JSON.stringify(body))
  for (const body of [{ visibility: 'public' }, { kind: 'comp' }, { presaleOnly: true }, { accessCode: 'X' }, { priceCents: 0 }, { scheduledReleaseAt: null }]) await bad(body)

  const fresh = { eventId: event.id, name: 'GA TIER 3', kind: 'ga', priceCents: 2000, inventoryCap: 5, admits: 1, maxPerOrder: 4, visibility: 'hidden', autoRelease: true }
  assert.equal((await admin('POST', null, fresh))?.status, 400)
  await admin('POST', null, { ...fresh, scheduledReleaseAt: ENDS.toISOString() })
  const made = await prisma.ticketType.findFirstOrThrow({ where: { name: 'GA TIER 3' } })
  assert.equal((await loadAutoReleaseIds(prisma, [made.id])).size, 1)
})

serial('a copied event does not release its tickets until an admin opts them in', async () => {
  const { prisma, event } = await scene()
  process.env.EVENT_MANAGER_API_TOKEN = TOKEN
  const req = new NextRequest('http://localhost/x', { method: 'POST', headers: { authorization: `Bearer ${TOKEN}` }, body: '{}' })
  const copy = await (await duplicateEvent(req, { params: Promise.resolve({ id: event.id }) })).json() as { id: string }
  const tiers = await prisma.ticketType.findMany({ where: { eventId: copy.id } })
  assert.equal(tiers.length, 2)
  assert.equal((await loadAutoReleaseIds(prisma, tiers.map((tier) => tier.id))).size, 0)
})

serial('a cached copy is not used past the next change, and pages are rebuilt after a release', async () => {
  const { prisma, event, tier2 } = await scene()
  const tiers = await prisma.ticketType.findMany({ where: { eventId: event.id } })
  const auto = new Set([tier2.id])
  assert.equal(nextChangeAt(tiers, auto, before), RELEASE.getTime())
  assert.equal(nextChangeAt(tiers, auto, RELEASE), ENDS.getTime())
  assert.equal(nextChangeAt(tiers, new Set(), RELEASE), null)

  const load = async () => ({ value: 'new', changesAt: null })
  const cached = { value: 'old', changesAt: RELEASE.getTime() }
  assert.equal(await freshAt(cached, load, before.getTime()), 'old')
  assert.equal(await freshAt(cached, load, RELEASE.getTime()), 'new')

  const window = 11 * 60_000
  assert.deepEqual(await recentlyReleasedSlugs(prisma, before, window), [])
  assert.deepEqual(await recentlyReleasedSlugs(prisma, RELEASE, window), [event.slug])
  assert.deepEqual(await recentlyReleasedSlugs(prisma, new Date(RELEASE.getTime() + window), window), [])
  await saveAutoRelease(prisma, tier2.id, false)
  assert.deepEqual(await recentlyReleasedSlugs(prisma, RELEASE, window), [])
})

test('the page refresh job needs the cron secret', async () => {
  process.env.CRON_SECRET = 'cron-secret-for-tests'
  assert.equal((await releaseCron(new NextRequest('http://localhost/x'))).status, 401)
  assert.equal((await releaseCron(new NextRequest('http://localhost/x', { headers: { authorization: 'Bearer wrong' } }))).status, 401)
})

test('the enable script names the 20 approved tiers and never the closed LADIES BOGO', () => {
  const sql = readFileSync(path.resolve(__dirname, '../../prisma/migrations/manual_auto_release_enable_2027.sql'), 'utf8')
  const update = sql.slice(sql.indexOf('UPDATE'), sql.indexOf(';'))
  const ids = update.match(/'cm[a-z0-9]{23}'/g) ?? []
  assert.equal(new Set(ids).size, 20)
  assert.doesNotMatch(update, /cmxvch36s000ekx08l6do6pla/)
})
