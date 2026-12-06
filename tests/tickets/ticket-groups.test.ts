import './env'
import assert from 'node:assert/strict'
import { NextRequest } from 'next/server'
import { test } from 'node:test'
import { POST as postComps } from '../../app/api/admin/comps/route'
import { PATCH as patchTicketGroup } from '../../app/api/admin/ticket-groups/[id]/route'
import { POST as postQuote } from '../../app/api/tickets/quote/route'
import { removeTicketGroup } from '../../lib/admin/ticket-groups'
import { createSession, hashPassword, SESSION_COOKIE } from '../../lib/admin/auth'
import { getPublicEventBySlug } from '../../lib/tickets/catalog'
import { createMultiTicketCheckout } from '../../lib/tickets/checkout-multi'
import { getPrisma } from '../../lib/tickets/db'
import { publicSheetSections } from '../../lib/tickets/sheet-groups'
import { publicVisible } from '../../lib/tickets/visibility'
import { fakePayments, resetDb, serial } from './helpers'

test('comp, door, and staff are not public ticket kinds', () => {
  assert.equal(publicVisible('ga'), true)
  assert.equal(publicVisible('vip'), true)
  assert.equal(publicVisible('early_bird'), true)
  assert.equal(publicVisible('group_bundle'), true)
  assert.equal(publicVisible('comp'), false)
  assert.equal(publicVisible('door'), false)
  assert.equal(publicVisible('staff'), false)
})

test('ungrouped sellable tickets fall under Tickets', () => {
  const sections = publicSheetSections({
    groups: [{ id: 'g1', name: 'VIP', tiers: [{ id: 'vip' }] }],
    tiers: [{ id: 'vip' }, { id: 'ga' }],
  })
  assert.deepEqual(sections.map((section) => section.label), ['VIP', 'Tickets'])
  assert.deepEqual(sections[1].tiers.map((tier) => tier.id), ['ga'])
})

async function seedGroupedEvent() {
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
  const event = await prisma.event.create({
    data: {
      slug: 'grouped-sample',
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
  const vip = await prisma.ticketGroup.create({
    data: { eventId: event.id, name: 'VIP', sortOrder: 1 },
  })
  const hidden = await prisma.ticketGroup.create({
    data: { eventId: event.id, name: 'Secret', sortOrder: 0, isHidden: true },
  })
  const empty = await prisma.ticketGroup.create({
    data: { eventId: event.id, name: 'Empty', sortOrder: 2 },
  })
  await prisma.ticketType.create({
    data: {
      eventId: event.id, name: 'Sample GA', kind: 'ga', priceCents: 2500,
      inventoryCap: 20, admits: 1, maxPerOrder: 6, sortOrder: 2,
    },
  })
  await prisma.ticketType.create({
    data: {
      eventId: event.id, name: 'Sample VIP', kind: 'vip', priceCents: 7500,
      inventoryCap: 10, admits: 1, maxPerOrder: 4, sortOrder: 0, groupId: vip.id,
    },
  })
  await prisma.ticketType.create({
    data: {
      eventId: event.id, name: 'Later VIP', kind: 'vip', priceCents: 8000,
      inventoryCap: 10, admits: 1, maxPerOrder: 4, sortOrder: 1, groupId: vip.id,
    },
  })
  const comp = await prisma.ticketType.create({
    data: {
      eventId: event.id, name: 'Comp', kind: 'comp', priceCents: 0,
      inventoryCap: 5, admits: 2, maxPerOrder: 4, sortOrder: 0, groupId: vip.id,
    },
  })
  await prisma.ticketType.create({
    data: {
      eventId: event.id, name: 'Hidden door', kind: 'door', priceCents: 1000,
      inventoryCap: 5, admits: 1, maxPerOrder: 2, groupId: hidden.id,
    },
  })
  return { event, vip, hidden, empty, comp }
}

serial('public data returns visible groups in order and leaves private kinds out', async () => {
  await resetDb()
  const { event, vip } = await seedGroupedEvent()
  const page = await getPublicEventBySlug(event.slug)
  assert.ok(page)
  assert.deepEqual(page?.groups.map((group) => group.name), ['VIP'])
  assert.deepEqual(page?.groups[0]?.tiers.map((tier) => tier.name), ['Sample VIP', 'Later VIP'])
  assert.equal(page?.groups[0]?.id, vip.id)
  assert.equal(page?.tiers.some((tier) => tier.kind === 'comp' || tier.kind === 'door' || tier.kind === 'staff'), false)
  const sections = publicSheetSections({ groups: page?.groups ?? [], tiers: page?.tiers ?? [] })
  assert.deepEqual(sections.map((section) => section.label), ['VIP', 'Tickets'])
  assert.equal(sections[1]?.tiers[0]?.name, 'Sample GA')
})

serial('checkout and the quote refuse a comp even when the client sends its id', async () => {
  await resetDb()
  const { comp } = await seedGroupedEvent()
  const quote = await postQuote(new NextRequest('http://localhost/api/tickets/quote', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ items: [{ ticketTypeId: comp.id, quantity: 1 }] }),
  }))
  assert.equal(quote.status, 404)
  const checkout = await createMultiTicketCheckout({
    items: [{ ticketTypeId: comp.id, quantity: 1 }],
    name: 'Buyer',
    email: 'buyer@example.com',
    idempotencyKey: 'comp-should-fail',
    rateSubject: 'comp-ip',
  }, { payments: fakePayments().payments })
  assert.equal(checkout.ok, false)
  if (!checkout.ok) assert.equal(checkout.status, 404)
})

serial('deleting a group is blocked until its tickets are moved out', async () => {
  await resetDb()
  const { vip, empty } = await seedGroupedEvent()
  const blocked = await removeTicketGroup(vip.id, false)
  assert.equal(blocked.ok, false)
  if (!blocked.ok) assert.equal(blocked.status, 409)
  const moved = await removeTicketGroup(vip.id, true)
  assert.equal(moved.ok, true)
  const loose = await getPrisma().ticketType.count({ where: { groupId: vip.id } })
  assert.equal(loose, 0)
  const removedEmpty = await removeTicketGroup(empty.id, false)
  assert.equal(removedEmpty.ok, true)
})

serial('an admin comp still consumes admits times quantity and leaves public inventory alone', async () => {
  await resetDb()
  const prisma = getPrisma()
  const { event, comp } = await seedGroupedEvent()
  const ga = await prisma.ticketType.findFirstOrThrow({ where: { eventId: event.id, kind: 'ga' } })
  const admin = await prisma.adminUser.create({
    data: { email: 'qa-comp@lovenrnb.com', passwordHash: await hashPassword('local-test-password') },
  })
  const cookie = await createSession(admin.id)
  try {
    await postComps(new NextRequest('http://localhost/api/admin/comps', {
      method: 'POST',
      headers: { 'content-type': 'application/json', cookie: `${SESSION_COOKIE}=${cookie}` },
      body: JSON.stringify({
        eventId: event.id,
        ticketTypeId: comp.id,
        quantity: 1,
        name: 'Guest',
        email: 'guest@example.com',
      }),
    }))
  } catch (error) {
    assert.match(String(error), /BREVO_API_KEY/)
  }
  const sold = await prisma.ticketType.findUniqueOrThrow({ where: { id: comp.id } })
  const publicGa = await prisma.ticketType.findUniqueOrThrow({ where: { id: ga.id } })
  assert.equal(sold.soldCount, 2)
  assert.equal(publicGa.soldCount, 0)
  assert.equal(await prisma.ticket.count({ where: { ticketTypeId: comp.id } }), 2)
})

function renameRequest(id: string, cookie: string | null, body: unknown) {
  const headers: Record<string, string> = { 'content-type': 'application/json' }
  if (cookie) headers.cookie = `${SESSION_COOKIE}=${cookie}`
  return patchTicketGroup(new NextRequest(`http://localhost/api/admin/ticket-groups/${id}`, {
    method: 'PATCH',
    headers,
    body: JSON.stringify(body),
  }), { params: Promise.resolve({ id }) })
}

async function adminCookie() {
  const prisma = getPrisma()
  const email = 'rename-groups@lovenrnb.test'
  let admin = await prisma.adminUser.findUnique({ where: { email } })
  if (!admin) {
    admin = await prisma.adminUser.create({
      data: { email, passwordHash: await hashPassword('local-test-password'), role: 'admin' },
    })
  }
  return createSession(admin.id)
}

async function snapshotSales(eventId: string) {
  const prisma = getPrisma()
  const [types, orders, items, tickets] = await Promise.all([
    prisma.ticketType.findMany({ where: { eventId }, orderBy: { id: 'asc' } }),
    prisma.order.findMany({ where: { eventId }, orderBy: { id: 'asc' } }),
    prisma.orderItem.findMany({ where: { ticketType: { eventId } }, orderBy: { id: 'asc' } }),
    prisma.ticket.findMany({ where: { eventId }, orderBy: { id: 'asc' } }),
  ])
  return { types, orders, items, tickets }
}

serial('an admin can rename a ticket group without changing tickets or orders', async () => {
  await resetDb()
  const prisma = getPrisma()
  const { event, vip } = await seedGroupedEvent()
  const vipTier = await prisma.ticketType.findFirstOrThrow({ where: { eventId: event.id, name: 'Sample VIP' } })
  const order = await prisma.order.create({
    data: {
      publicNumber: 'RNB-RENAME-1',
      eventId: event.id,
      email: 'buyer@example.com',
      name: 'Buyer',
      status: 'paid',
      faceCents: 7500,
      totalCents: 7500,
      stripeCheckoutSessionId: 'cs_test_rename_group',
      paidAt: new Date('2099-01-01T00:00:00.000Z'),
    },
  })
  const item = await prisma.orderItem.create({
    data: {
      orderId: order.id,
      ticketTypeId: vipTier.id,
      quantity: 1,
      admits: 1,
      unitPriceCents: 7500,
      lineTotalCents: 7500,
    },
  })
  await prisma.ticket.create({
    data: {
      eventId: event.id,
      orderId: order.id,
      orderItemId: item.id,
      ticketTypeId: vipTier.id,
      ownerEmail: 'buyer@example.com',
      ownerName: 'Buyer',
      status: 'issued',
    },
  })
  const before = await snapshotSales(event.id)
  const othersBefore = await prisma.ticketGroup.findMany({
    where: { eventId: event.id, id: { not: vip.id } },
    orderBy: { id: 'asc' },
  })
  const cookie = await adminCookie()

  const renamed = await renameRequest(vip.id, cookie, { eventId: event.id, name: '  Balcony  ' })
  assert.equal(renamed.status, 200)
  assert.equal(((await renamed.json()) as { name: string }).name, 'Balcony')

  const row = await prisma.ticketGroup.findUniqueOrThrow({ where: { id: vip.id } })
  assert.equal(row.name, 'Balcony')
  assert.equal(row.eventId, event.id)
  assert.equal(row.description, vip.description)
  assert.equal(row.sortOrder, vip.sortOrder)
  assert.equal(row.isHidden, vip.isHidden)
  assert.equal(row.createdAt.getTime(), vip.createdAt.getTime())
  assert.deepEqual(
    await prisma.ticketGroup.findMany({ where: { eventId: event.id, id: { not: vip.id } }, orderBy: { id: 'asc' } }),
    othersBefore,
  )
  assert.deepEqual(await snapshotSales(event.id), before)

  const page = await getPublicEventBySlug(event.slug)
  assert.deepEqual(page?.groups.map((group) => group.name), ['Balcony'])

  const hidden = await renameRequest(vip.id, cookie, { isHidden: true })
  assert.equal(hidden.status, 200)
  const afterHide = await prisma.ticketGroup.findUniqueOrThrow({ where: { id: vip.id } })
  assert.equal(afterHide.name, 'Balcony')
  assert.equal(afterHide.isHidden, true)
  assert.deepEqual(await snapshotSales(event.id), before)
})

serial('a blank group name is rejected', async () => {
  await resetDb()
  const { event, vip } = await seedGroupedEvent()
  const cookie = await adminCookie()
  for (const name of ['', '   ']) {
    const res = await renameRequest(vip.id, cookie, { eventId: event.id, name })
    assert.equal(res.status, 400)
    assert.equal(((await res.json()) as { error: string }).error, 'Name is required')
  }
  const row = await getPrisma().ticketGroup.findUniqueOrThrow({ where: { id: vip.id } })
  assert.equal(row.name, 'VIP')
})

serial('a group name longer than 60 characters is rejected', async () => {
  await resetDb()
  const { event, vip } = await seedGroupedEvent()
  const cookie = await adminCookie()
  const accepted = await renameRequest(vip.id, cookie, { eventId: event.id, name: 'y'.repeat(60) })
  assert.equal(accepted.status, 200)
  const tooLong = await renameRequest(vip.id, cookie, { eventId: event.id, name: ` ${'y'.repeat(61)} ` })
  assert.equal(tooLong.status, 400)
  assert.match(((await tooLong.json()) as { error: string }).error, /60/)
  const row = await getPrisma().ticketGroup.findUniqueOrThrow({ where: { id: vip.id } })
  assert.equal(row.name, 'y'.repeat(60))
})

serial('a group cannot be renamed from a different event', async () => {
  await resetDb()
  const prisma = getPrisma()
  const { event, vip } = await seedGroupedEvent()
  const before = await snapshotSales(event.id)
  const other = await prisma.event.create({
    data: {
      slug: 'other-sample',
      name: 'Other sample',
      status: 'draft',
      salesMode: 'off',
      venueId: event.venueId,
      startsAt: new Date('2099-10-10T02:00:00.000Z'),
      endsAt: new Date('2099-10-10T06:00:00.000Z'),
      doorsAt: new Date('2099-10-10T02:00:00.000Z'),
      agePolicy: '18+',
      description: 'Other',
      confirmation: 'unconfirmed',
      feeMode: 'all_in',
    },
  })
  const cookie = await adminCookie()
  const res = await renameRequest(vip.id, cookie, { eventId: other.id, name: 'Stolen' })
  assert.equal(res.status, 404)
  const row = await prisma.ticketGroup.findUniqueOrThrow({ where: { id: vip.id } })
  assert.equal(row.name, 'VIP')
  assert.equal(row.eventId, event.id)
  assert.deepEqual(await snapshotSales(event.id), before)
})

serial('renaming a group requires an admin session', async () => {
  await resetDb()
  const { event, vip } = await seedGroupedEvent()
  const res = await renameRequest(vip.id, null, { eventId: event.id, name: 'Balcony' })
  assert.equal(res.status, 401)
  const row = await getPrisma().ticketGroup.findUniqueOrThrow({ where: { id: vip.id } })
  assert.equal(row.name, 'VIP')
})
