import './env'
import assert from 'node:assert/strict'
import { NextRequest } from 'next/server'
import test from 'node:test'
import { GET as getEvent } from '../../app/api/admin/events/[id]/route'
import { POST as reorderGroups } from '../../app/api/admin/ticket-groups/reorder/route'
import { createSession, hashPassword, SESSION_COOKIE } from '../../lib/admin/auth'
import { orderedTicketGroupIds } from '../../lib/admin/ticket-groups'
import { getPublicEventBySlug } from '../../lib/tickets/catalog'
import { getPrisma } from '../../lib/tickets/db'
import { publicSheetSections } from '../../lib/tickets/sheet-groups'
import { sortTiersCheapestFirst } from '../../lib/tickets/tier-order'
import { resetDb, serial } from './helpers'

test('group order is a full permutation of the current groups', () => {
  assert.deepEqual(orderedTicketGroupIds(['a', 'b', 'c'], ['c', 'a', 'b']), [
    { id: 'c', sortOrder: 0 },
    { id: 'a', sortOrder: 1 },
    { id: 'b', sortOrder: 2 },
  ])
  assert.equal(orderedTicketGroupIds(['a', 'b'], ['a']), null)
  assert.equal(orderedTicketGroupIds(['a'], ['a', 'b']), null)
  assert.equal(orderedTicketGroupIds(['a', 'b'], ['a', 'a']), null)
  assert.deepEqual(orderedTicketGroupIds([], []), [])
})

test('tiers in a group are cheapest first, and equal prices keep sortOrder', () => {
  const sorted = sortTiersCheapestFirst([
    { id: 'late', priceCents: 4000, sortOrder: 0 },
    { id: 'standard', priceCents: 1500, sortOrder: 1 },
    { id: 'early', priceCents: 1500, sortOrder: 3 },
    { id: 'sold', priceCents: 1000, sortOrder: 4 },
  ])
  assert.deepEqual(sorted.map((tier) => tier.id), ['sold', 'standard', 'early', 'late'])
})

test('the public sheet keeps the admin group order, lists cheapest tiers first, and leaves ungrouped tickets last', () => {
  const sections = publicSheetSections({
    groups: [
      {
        id: 'balcony',
        name: 'Balcony',
        tiers: [{ id: 'balcony', priceCents: 6000, sortOrder: 0 }],
      },
      {
        id: 'floor',
        name: 'Floor',
        tiers: [
          { id: 'late', priceCents: 4000, sortOrder: 0 },
          { id: 'standard', priceCents: 1500, sortOrder: 1 },
          { id: 'early', priceCents: 1500, sortOrder: 3 },
          { id: 'sold', priceCents: 1000, sortOrder: 4 },
        ],
      },
    ],
    tiers: [
      { id: 'late', priceCents: 4000, sortOrder: 0 },
      { id: 'loose-high', priceCents: 3000, sortOrder: 0 },
      { id: 'standard', priceCents: 1500, sortOrder: 1 },
      { id: 'loose-low', priceCents: 1200, sortOrder: 9 },
      { id: 'sold', priceCents: 1000, sortOrder: 4 },
    ],
  })
  assert.deepEqual(sections.map((section) => section.label), ['Balcony', 'Floor', 'Tickets'])
  assert.deepEqual(sections[1]?.tiers.map((tier) => tier.id), ['sold', 'standard', 'early', 'late'])
  assert.deepEqual(sections[2]?.tiers.map((tier) => tier.id), ['loose-low', 'loose-high'])
})

async function adminCookie() {
  const prisma = getPrisma()
  const email = 'group-order@lovenrnb.test'
  let admin = await prisma.adminUser.findUnique({ where: { email } })
  if (!admin) {
    admin = await prisma.adminUser.create({
      data: { email, passwordHash: await hashPassword('local-test-password'), role: 'admin' },
    })
  }
  return createSession(admin.id)
}

async function seedEvent(slug: string) {
  const prisma = getPrisma()
  const venue = await prisma.venue.create({
    data: {
      name: 'The Example Hall',
      address: '100 Sample Street',
      city: 'Houston',
      state: 'TX',
      postalCode: '00000',
      timezone: 'America/Chicago',
    },
  })
  return prisma.event.create({
    data: {
      slug,
      name: 'SAMPLE EVENT - not real',
      status: 'published',
      salesMode: 'onsale',
      venueId: venue.id,
      startsAt: new Date('2099-09-10T02:00:00.000Z'),
      endsAt: new Date('2099-09-10T06:00:00.000Z'),
      doorsAt: new Date('2099-09-10T02:00:00.000Z'),
      agePolicy: '18+',
      description: 'Sample',
      confirmation: 'founder_confirmed',
      feeMode: 'all_in',
      isSample: true,
    },
  })
}

function reorderRequest(cookie: string | null, body: unknown) {
  const headers: Record<string, string> = { 'content-type': 'application/json' }
  if (cookie) headers.cookie = `${SESSION_COOKIE}=${cookie}`
  return reorderGroups(new NextRequest('http://localhost/api/admin/ticket-groups/reorder', {
    method: 'POST',
    headers,
    body: JSON.stringify(body),
  }))
}

function reloadEvent(id: string, cookie: string) {
  return getEvent(new NextRequest(`http://localhost/api/admin/events/${id}`, {
    headers: { cookie: `${SESSION_COOKIE}=${cookie}` },
  }), { params: Promise.resolve({ id }) })
}

serial('group ordering persists through save and reload, and the public page follows it', async () => {
  await resetDb()
  const prisma = getPrisma()
  const event = await seedEvent('group-order-sample')
  const vip = await prisma.ticketGroup.create({
    data: { eventId: event.id, name: 'VIP', sortOrder: 0, createdAt: new Date('2026-01-01T00:00:00.000Z') },
  })
  const balcony = await prisma.ticketGroup.create({
    data: { eventId: event.id, name: 'Balcony', sortOrder: 0, createdAt: new Date('2026-01-02T00:00:00.000Z') },
  })
  const floor = await prisma.ticketGroup.create({
    data: { eventId: event.id, name: 'Floor', sortOrder: 0, createdAt: new Date('2026-01-03T00:00:00.000Z') },
  })
  for (const group of [vip, balcony, floor]) {
    await prisma.ticketType.create({
      data: {
        eventId: event.id,
        name: `${group.name} GA`,
        kind: 'ga',
        priceCents: 2500,
        inventoryCap: 10,
        admits: 1,
        maxPerOrder: 4,
        sortOrder: 0,
        groupId: group.id,
      },
    })
  }
  const cookie = await adminCookie()

  const before = await reloadEvent(event.id, cookie)
  assert.equal(before.status, 200)
  const beforeBody = await before.json() as { ticketGroups: { name: string }[] }
  assert.deepEqual(beforeBody.ticketGroups.map((group) => group.name), ['VIP', 'Balcony', 'Floor'])

  const saved = await reorderRequest(cookie, { eventId: event.id, ids: [floor.id, balcony.id, vip.id] })
  assert.equal(saved.status, 200)
  const savedBody = await saved.json() as { groups: { name: string; sortOrder: number }[] }
  assert.deepEqual(savedBody.groups.map((group) => group.name), ['Floor', 'Balcony', 'VIP'])
  assert.deepEqual(savedBody.groups.map((group) => group.sortOrder), [0, 1, 2])

  const reloaded = await reloadEvent(event.id, cookie)
  assert.equal(reloaded.status, 200)
  const reloadedBody = await reloaded.json() as { ticketGroups: { name: string; sortOrder: number }[] }
  assert.deepEqual(reloadedBody.ticketGroups.map((group) => group.name), ['Floor', 'Balcony', 'VIP'])
  assert.deepEqual(reloadedBody.ticketGroups.map((group) => group.sortOrder), [0, 1, 2])

  const page = await getPublicEventBySlug(event.slug)
  assert.deepEqual(page?.groups.map((group) => group.name), ['Floor', 'Balcony', 'VIP'])
})

serial('a group order that drops or repeats a group is rejected', async () => {
  await resetDb()
  const prisma = getPrisma()
  const event = await seedEvent('group-order-reject')
  const vip = await prisma.ticketGroup.create({
    data: { eventId: event.id, name: 'VIP', sortOrder: 0 },
  })
  const floor = await prisma.ticketGroup.create({
    data: { eventId: event.id, name: 'Floor', sortOrder: 1 },
  })
  const cookie = await adminCookie()
  const before = await prisma.ticketGroup.findMany({ where: { eventId: event.id }, orderBy: { id: 'asc' } })
  const dropped = await reorderRequest(cookie, { eventId: event.id, ids: [vip.id] })
  assert.equal(dropped.status, 400)
  const repeated = await reorderRequest(cookie, { eventId: event.id, ids: [vip.id, vip.id] })
  assert.equal(repeated.status, 400)
  const after = await prisma.ticketGroup.findMany({ where: { eventId: event.id }, orderBy: { id: 'asc' } })
  assert.deepEqual(after.map((group) => [group.id, group.sortOrder]), before.map((group) => [group.id, group.sortOrder]))
  assert.equal(floor.sortOrder, 1)
})

serial('reordering groups requires an admin session', async () => {
  await resetDb()
  const event = await seedEvent('group-order-auth')
  const res = await reorderRequest(null, { eventId: event.id, ids: [] })
  assert.equal(res.status, 401)
})

serial('public groups follow sortOrder and tiers inside a group are cheapest first', async () => {
  await resetDb()
  const prisma = getPrisma()
  const event = await seedEvent('cheapest-first-sample')
  const balcony = await prisma.ticketGroup.create({
    data: { eventId: event.id, name: 'Balcony', sortOrder: 0 },
  })
  const floor = await prisma.ticketGroup.create({
    data: { eventId: event.id, name: 'Floor', sortOrder: 1 },
  })
  await prisma.ticketGroup.create({
    data: { eventId: event.id, name: 'Secret', sortOrder: 2, isHidden: true },
  })
  await prisma.ticketGroup.create({
    data: { eventId: event.id, name: 'Empty', sortOrder: 3 },
  })
  await prisma.ticketType.create({
    data: {
      eventId: event.id, name: 'Balcony reserved', kind: 'vip', priceCents: 6000,
      inventoryCap: 8, admits: 1, maxPerOrder: 4, sortOrder: 0, groupId: balcony.id,
    },
  })
  await prisma.ticketType.createMany({
    data: [
      {
        eventId: event.id, name: 'Floor late', kind: 'ga', priceCents: 4000,
        inventoryCap: 20, admits: 1, maxPerOrder: 6, sortOrder: 0, groupId: floor.id,
      },
      {
        eventId: event.id, name: 'Floor standard', kind: 'ga', priceCents: 1500,
        inventoryCap: 20, admits: 1, maxPerOrder: 6, sortOrder: 1, groupId: floor.id,
      },
      {
        eventId: event.id, name: 'Floor early', kind: 'early_bird', priceCents: 1500,
        inventoryCap: 20, admits: 1, maxPerOrder: 6, sortOrder: 3, groupId: floor.id,
      },
      {
        eventId: event.id, name: 'Floor sold out', kind: 'ga', priceCents: 1000,
        inventoryCap: 5, soldCount: 5, admits: 1, maxPerOrder: 4, sortOrder: 4, groupId: floor.id,
      },
      {
        eventId: event.id, name: 'Floor comp', kind: 'comp', priceCents: 0,
        inventoryCap: 4, admits: 1, maxPerOrder: 2, sortOrder: 0, groupId: floor.id,
      },
      {
        eventId: event.id, name: 'Floor staff', kind: 'staff', priceCents: 0,
        inventoryCap: 4, admits: 1, maxPerOrder: 2, sortOrder: 1, groupId: floor.id,
      },
      {
        eventId: event.id, name: 'Floor door', kind: 'door', priceCents: 500,
        inventoryCap: 4, admits: 1, maxPerOrder: 2, sortOrder: 2, groupId: floor.id,
      },
      {
        eventId: event.id, name: 'Loose high', kind: 'ga', priceCents: 3000,
        inventoryCap: 10, admits: 1, maxPerOrder: 4, sortOrder: 0,
      },
      {
        eventId: event.id, name: 'Loose low', kind: 'ga', priceCents: 1200,
        inventoryCap: 10, admits: 1, maxPerOrder: 4, sortOrder: 9,
      },
    ],
  })

  const page = await getPublicEventBySlug(event.slug)
  assert.ok(page)
  assert.deepEqual(page?.groups.map((group) => group.name), ['Balcony', 'Floor'])
  assert.deepEqual(page?.groups[1]?.tiers.map((tier) => tier.name), [
    'Floor sold out',
    'Floor standard',
    'Floor early',
    'Floor late',
  ])
  assert.equal(page?.groups[1]?.tiers[0]?.onSale, false)
  assert.equal(page?.groups[1]?.tiers[0]?.reason, 'Sold out')
  assert.equal(page?.groups[1]?.tiers[1]?.priceCents, 1500)
  assert.equal(page?.groups[1]?.tiers[2]?.priceCents, 1500)
  assert.equal(page?.tiers.some((tier) => tier.kind === 'comp' || tier.kind === 'door' || tier.kind === 'staff'), false)

  const sections = publicSheetSections({ groups: page?.groups ?? [], tiers: page?.tiers ?? [] })
  assert.deepEqual(sections.map((section) => section.label), ['Balcony', 'Floor', 'Tickets'])
  assert.deepEqual(sections[1]?.tiers.map((tier) => tier.name), [
    'Floor sold out',
    'Floor standard',
    'Floor early',
    'Floor late',
  ])
  assert.deepEqual(sections[2]?.tiers.map((tier) => tier.name), ['Loose low', 'Loose high'])
})
