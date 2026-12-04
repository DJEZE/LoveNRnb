import './env'
import assert from 'node:assert/strict'
import { NextRequest } from 'next/server'
import { test } from 'node:test'
import { POST as postComps } from '../../app/api/admin/comps/route'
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
