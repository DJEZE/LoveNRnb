import './env'
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { NextRequest } from 'next/server'
import type { OrderStatus, TicketStatus } from '@prisma/client'
import { GET } from '../../app/api/admin/events/[id]/door-orders/route'
import { createSession, hashPassword, SESSION_COOKIE } from '../../lib/admin/auth'
import {
  doorBucket,
  matchesDoorSearch,
  scannedCounts,
  toDoorOrder,
} from '../../lib/admin/door-list'
import { listDoorOrders } from '../../lib/admin/door-orders'
import { formatWallTime } from '../../lib/tickets/zoned-time'
import { getPrisma } from '../../lib/tickets/db'
import { createTier, resetDb, serial } from './helpers'

test('scanned and not-scanned split on none, partial, and all, and search matches name, email, and order number', () => {
  const none = { status: 'paid', tickets: [{ status: 'issued' }, { status: 'issued' }, { status: 'issued' }] }
  assert.equal(doorBucket(none), 'not_scanned')
  assert.deepEqual(scannedCounts(none.tickets), { scanned: 0, total: 3 })

  const partial = { status: 'paid', tickets: [{ status: 'checked_in' }, { status: 'checked_in' }, { status: 'issued' }] }
  assert.equal(doorBucket(partial), 'scanned')
  assert.deepEqual(scannedCounts(partial.tickets), { scanned: 2, total: 3 })

  const all = { status: 'paid', tickets: [{ status: 'checked_in' }, { status: 'checked_in' }] }
  assert.equal(doorBucket(all), 'scanned')
  assert.deepEqual(scannedCounts(all.tickets), { scanned: 2, total: 2 })

  assert.equal(doorBucket({ status: 'refunded', tickets: [{ status: 'checked_in' }] }), 'excluded')
  assert.equal(doorBucket({ status: 'cancelled', tickets: [{ status: 'issued' }] }), 'excluded')
  assert.equal(doorBucket({ status: 'pending', tickets: [{ status: 'issued' }] }), 'excluded')
  assert.equal(doorBucket({ status: 'paid', tickets: [] }), 'excluded')

  const ada = { name: 'Ada Lovelace', email: 'ada@example.com', publicNumber: 'LNR-100' }
  assert.equal(matchesDoorSearch(ada, ' ada '), true)
  assert.equal(matchesDoorSearch(ada, 'ADA@EXAMPLE.COM'), true)
  assert.equal(matchesDoorSearch(ada, 'lnr-100'), true)
  assert.equal(matchesDoorSearch(ada, 'grace'), false)
  assert.equal(matchesDoorSearch(ada, '   '), true)
  assert.equal(matchesDoorSearch({ ...ada, phone: '555-0199' }, '0199'), true)

  const scannedAt = new Date('2026-06-15T02:41:00.000Z')
  const view = toDoorOrder({
    id: 'ord',
    publicNumber: 'LNR-200',
    name: 'Grace Hopper',
    email: 'grace@example.com',
    phone: '555-0100',
    buyerGender: 'FEMALE',
    status: 'paid',
    createdAt: new Date('2026-06-01T18:00:00.000Z'),
    tickets: [
      {
        id: 't1',
        ownerName: 'Grace Hopper',
        status: 'checked_in',
        checkedInAt: new Date('2026-06-15T02:40:00.000Z'),
        ticketType: { name: 'GA', kind: 'ga' },
      },
      {
        id: 't2',
        ownerName: 'Grace Hopper',
        status: 'checked_in',
        checkedInAt: scannedAt,
        ticketType: { name: 'VIP', kind: 'vip' },
      },
      {
        id: 't3',
        ownerName: 'Guest',
        status: 'issued',
        checkedInAt: null,
        ticketType: { name: 'Guest', kind: 'comp' },
      },
    ],
  })
  assert.equal(view.phone, '555-0100')
  assert.equal(view.gender, 'FEMALE')
  assert.equal(view.scannedCount, 2)
  assert.equal(view.ticketCount, 3)
  assert.equal(view.comp, true)
  assert.equal(view.typeLabel, '1× GA, 1× VIP, 1× Guest')
  assert.equal(view.latestScanAt, scannedAt.toISOString())
  assert.equal(view.tickets[2].comp, true)
  assert.equal(view.tickets[2].state, 'not_scanned')
  assert.equal(formatWallTime(scannedAt, 'America/Chicago'), '9:41 PM')
})

async function makeOrder(input: {
  eventId: string
  tierId: string
  name: string
  email: string
  publicNumber: string
  status: OrderStatus
  createdAt: Date
  tickets: { status: TicketStatus; checkedInAt?: Date }[]
}) {
  const prisma = getPrisma()
  const order = await prisma.order.create({
    data: {
      publicNumber: input.publicNumber,
      eventId: input.eventId,
      email: input.email,
      name: input.name,
      status: input.status,
      faceCents: 0,
      totalCents: 0,
      stripeCheckoutSessionId: `cs_${input.publicNumber}`,
      createdAt: input.createdAt,
      paidAt: input.status === 'pending' || input.status === 'failed' ? null : input.createdAt,
    },
  })
  const item = await prisma.orderItem.create({
    data: {
      orderId: order.id,
      ticketTypeId: input.tierId,
      quantity: Math.max(input.tickets.length, 1),
      admits: 1,
      unitPriceCents: 0,
      lineTotalCents: 0,
    },
  })
  for (let index = 0; index < input.tickets.length; index += 1) {
    const ticket = input.tickets[index]
    await prisma.ticket.create({
      data: {
        eventId: input.eventId,
        orderId: order.id,
        orderItemId: item.id,
        ticketTypeId: input.tierId,
        ownerEmail: input.email,
        ownerName: input.name,
        status: ticket.status,
        checkedInAt: ticket.checkedInAt ?? null,
        issuedAt: new Date(input.createdAt.getTime() + index * 1000),
      },
    })
  }
}

function request(url: string, cookie?: string) {
  return new NextRequest(url, {
    headers: cookie ? { cookie: `${SESSION_COOKIE}=${cookie}` } : {},
  })
}

serial('door orders list splits scans, searches, paginates, and rejects a missing session', async () => {
  await resetDb()
  const prisma = getPrisma()
  const { event, tier } = await createTier({ slug: 'door-orders' })
  const comp = await prisma.ticketType.create({
    data: {
      eventId: event.id,
      name: 'Guest',
      kind: 'comp',
      priceCents: 0,
      inventoryCap: 20,
      admits: 1,
      maxPerOrder: 4,
      minPerOrder: 1,
    },
  })
  const early = new Date('2026-06-01T18:00:00.000Z')
  const later = new Date('2026-06-02T18:00:00.000Z')
  const newest = new Date('2026-06-03T18:00:00.000Z')
  const firstScan = new Date('2026-06-15T02:40:00.000Z')
  const lastScan = new Date('2026-06-15T02:41:00.000Z')

  await makeOrder({
    eventId: event.id,
    tierId: tier.id,
    name: 'Ada Lovelace',
    email: 'ada@example.com',
    publicNumber: 'LNR-100',
    status: 'paid',
    createdAt: early,
    tickets: [{ status: 'issued' }, { status: 'issued' }, { status: 'issued' }],
  })
  await makeOrder({
    eventId: event.id,
    tierId: tier.id,
    name: 'Grace Hopper',
    email: 'grace@example.com',
    publicNumber: 'LNR-200',
    status: 'paid',
    createdAt: later,
    tickets: [
      { status: 'checked_in', checkedInAt: firstScan },
      { status: 'checked_in', checkedInAt: lastScan },
      { status: 'issued' },
    ],
  })
  await makeOrder({
    eventId: event.id,
    tierId: tier.id,
    name: 'Barbara Liskov',
    email: 'barbara@example.com',
    publicNumber: 'LNR-300',
    status: 'paid',
    createdAt: newest,
    tickets: [
      { status: 'checked_in', checkedInAt: firstScan },
      { status: 'checked_in', checkedInAt: firstScan },
    ],
  })
  await makeOrder({
    eventId: event.id,
    tierId: comp.id,
    name: 'Comp Guest',
    email: 'comp@example.com',
    publicNumber: 'LNR-400',
    status: 'paid',
    createdAt: newest,
    tickets: [{ status: 'issued' }],
  })
  await makeOrder({
    eventId: event.id,
    tierId: tier.id,
    name: 'Refunded Person',
    email: 'refund@example.com',
    publicNumber: 'LNR-500',
    status: 'refunded',
    createdAt: newest,
    tickets: [{ status: 'refunded' }],
  })
  await makeOrder({
    eventId: event.id,
    tierId: tier.id,
    name: 'Cancelled Person',
    email: 'cancel@example.com',
    publicNumber: 'LNR-600',
    status: 'cancelled',
    createdAt: newest,
    tickets: [{ status: 'issued' }],
  })
  await makeOrder({
    eventId: event.id,
    tierId: tier.id,
    name: 'Disputed Buyer',
    email: 'dispute@example.com',
    publicNumber: 'LNR-700',
    status: 'disputed',
    createdAt: early,
    tickets: [{ status: 'issued' }],
  })

  const scanned = await listDoorOrders({
    eventId: event.id,
    tab: 'scanned',
    query: '',
    sort: 'newest',
    limit: 40,
    offset: 0,
  })
  assert.ok(scanned)
  assert.deepEqual(scanned.orders.map((order) => order.publicNumber), ['LNR-300', 'LNR-200'])
  const partial = scanned.orders.find((order) => order.publicNumber === 'LNR-200')
  assert.ok(partial)
  assert.equal(partial.scannedCount, 2)
  assert.equal(partial.ticketCount, 3)
  assert.equal(partial.latestScanAt, lastScan.toISOString())
  const all = scanned.orders.find((order) => order.publicNumber === 'LNR-300')
  assert.ok(all)
  assert.equal(all.scannedCount, 2)
  assert.equal(all.ticketCount, 2)

  const waiting = await listDoorOrders({
    eventId: event.id,
    tab: 'not_scanned',
    query: '',
    sort: 'name',
    limit: 40,
    offset: 0,
  })
  assert.ok(waiting)
  assert.deepEqual(waiting.orders.map((order) => order.publicNumber), ['LNR-100', 'LNR-400', 'LNR-700'])
  const none = waiting.orders.find((order) => order.publicNumber === 'LNR-100')
  assert.ok(none)
  assert.equal(none.scannedCount, 0)
  assert.equal(none.ticketCount, 3)
  const compOrder = waiting.orders.find((order) => order.publicNumber === 'LNR-400')
  assert.ok(compOrder)
  assert.equal(compOrder.comp, true)
  assert.equal(compOrder.tickets[0].comp, true)

  const byName = await listDoorOrders({
    eventId: event.id,
    tab: 'not_scanned',
    query: '  ADA ',
    sort: 'newest',
    limit: 40,
    offset: 0,
  })
  assert.deepEqual(byName?.orders.map((order) => order.email), ['ada@example.com'])

  const byEmail = await listDoorOrders({
    eventId: event.id,
    tab: 'scanned',
    query: 'GRACE@EXAMPLE.COM',
    sort: 'newest',
    limit: 40,
    offset: 0,
  })
  assert.deepEqual(byEmail?.orders.map((order) => order.publicNumber), ['LNR-200'])

  const byNumber = await listDoorOrders({
    eventId: event.id,
    tab: 'scanned',
    query: 'lnr-300',
    sort: 'oldest',
    limit: 40,
    offset: 0,
  })
  assert.deepEqual(byNumber?.orders.map((order) => order.name), ['Barbara Liskov'])

  const page = await listDoorOrders({
    eventId: event.id,
    tab: 'scanned',
    query: '',
    sort: 'newest',
    limit: 1,
    offset: 0,
  })
  assert.equal(page?.orders.length, 1)
  assert.equal(page?.hasMore, true)
  assert.equal(page?.orders[0].publicNumber, 'LNR-300')

  const url = `http://localhost/api/admin/events/${event.id}/door-orders`
  const missing = await GET(request(url), { params: Promise.resolve({ id: event.id }) })
  assert.equal(missing.status, 401)
  const invalid = await GET(request(url, 'ab'.repeat(32)), { params: Promise.resolve({ id: event.id }) })
  assert.equal(invalid.status, 401)

  const admin = await prisma.adminUser.create({
    data: {
      email: 'door@lovenrnb.com',
      passwordHash: await hashPassword('local-test-password'),
      role: 'admin',
    },
  })
  const cookie = await createSession(admin.id)
  const allowed = await GET(request(`${url}?tab=not_scanned&q=comp@example.com`, cookie), { params: Promise.resolve({ id: event.id }) })
  assert.equal(allowed.status, 200)
  const body = await allowed.json() as { orders: { publicNumber: string; comp: boolean }[] }
  assert.deepEqual(body.orders.map((order) => order.publicNumber), ['LNR-400'])
  assert.equal(body.orders[0].comp, true)

  const missingEvent = await GET(request('http://localhost/api/admin/events/missing/door-orders', cookie), { params: Promise.resolve({ id: 'missing' }) })
  assert.equal(missingEvent.status, 404)
})
