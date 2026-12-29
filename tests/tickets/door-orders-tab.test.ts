import './env'
import assert from 'node:assert/strict'
import crypto from 'node:crypto'
import { createRequire } from 'node:module'
import { test } from 'node:test'
import { doorPlaceholderEmail } from '../../lib/staff/door-email'
import { getPrisma } from '../../lib/tickets/db'
import type { DoorOrder } from '../../mobile/src/lib/api'
import { orderStatus, shortWhen, visibleOrders } from '../../mobile/src/lib/door-orders'
import { createTier, resetDb, serial } from './helpers'

let signedInAs: string | null = null
const load = createRequire(__filename)
const clerkPath = load.resolve('@clerk/nextjs/server')
load.cache[clerkPath] = {
  id: clerkPath, filename: clerkPath, loaded: true, children: [], paths: [], path: '', isPreloading: false, require: load, parent: null,
  exports: { auth: async () => ({ userId: signedInAs }), currentUser: async () => signedInAs && { emailAddresses: [{ emailAddress: signedInAs, verification: { status: 'verified' } }] } },
} as unknown as NodeJS.Module

type Made = Awaited<ReturnType<typeof createTier>>
type Status = 'issued' | 'checked_in' | 'void' | 'refunded' | 'transferred'

async function order(made: Made, name: string, statuses: Status[], over: { email?: string; status?: 'paid' | 'refunded' | 'pending' } = {}) {
  const prisma = getPrisma()
  const row = await prisma.order.create({
    data: { publicNumber: `T-${crypto.randomUUID()}`, eventId: made.event.id, email: over.email ?? `${name}@example.com`, name, status: over.status ?? 'paid', faceCents: 0, totalCents: 0 },
  })
  const item = await prisma.orderItem.create({ data: { orderId: row.id, ticketTypeId: made.tier.id, quantity: statuses.length, admits: 1, unitPriceCents: 0, lineTotalCents: 0 } })
  const tickets = []
  for (const status of statuses) {
    tickets.push(await prisma.ticket.create({
      data: { eventId: made.event.id, orderId: row.id, orderItemId: item.id, ticketTypeId: made.tier.id, ownerEmail: row.email, ownerName: name, status, checkedInAt: status === 'checked_in' ? new Date('2027-01-01T06:00:00Z') : null },
    }))
  }
  return { row, tickets }
}

const staffUser = (role: string, eventId: string | null) =>
  getPrisma().adminUser.create({ data: { email: `${role}-${crypto.randomUUID()}@x.com`, passwordHash: 'disabled:x', role, eventId } })

async function routes() {
  const list = await import('../../app/api/mobile/door/events/[id]/orders/route')
  const checkIn = await import('../../app/api/mobile/door/events/[id]/orders/check-in/route')
  const ctx = (id: string) => ({ params: Promise.resolve({ id }) })
  return {
    list: (id: string) => list.GET(new Request('http://localhost/x'), ctx(id)),
    checkIn: (id: string, body: object) => checkIn.POST(new Request('http://localhost/x', { method: 'POST', body: JSON.stringify(body) }), ctx(id)),
  }
}

serial('orders tab: lists paid orders with usable tickets only, for admins only', async () => {
  await resetDb()
  const made = await createTier({ slug: 'mine' })
  const other = await createTier({ slug: 'other' })
  await order(made, 'Partial', ['checked_in', 'issued', 'void', 'refunded', 'transferred'])
  await order(made, 'Walkup', ['checked_in'], { email: doorPlaceholderEmail('k1') })
  await order(made, 'AllVoid', ['void'])
  await order(made, 'Refunded', ['issued'], { status: 'refunded' })
  await order(made, 'Unpaid', ['issued'], { status: 'pending' })
  await order(other, 'Elsewhere', ['issued'])
  const staff = await staffUser('door_staff', made.event.id)
  const admin = await staffUser('admin', null)
  const r = await routes()

  signedInAs = null
  assert.equal((await r.list(made.event.id)).status, 401)
  signedInAs = 'fan@example.com'
  assert.equal((await r.list(made.event.id)).status, 403)
  signedInAs = staff.email
  assert.equal((await r.list(made.event.id)).status, 403, 'door staff only scan, even at their own event')
  signedInAs = admin.email

  const res = await r.list(made.event.id)
  assert.equal(res.status, 200)
  const { orders, timeZone } = await res.json() as { orders: DoorOrder[]; timeZone: string }
  assert.equal(timeZone, 'America/Chicago')
  assert.deepEqual(orders.map((o) => o.buyerName).sort(), ['Partial', 'Walkup'])
  const partial = orders.find((o) => o.buyerName === 'Partial')!
  assert.deepEqual([partial.ticketCount, partial.scannedCount, partial.tickets.length], [2, 1, 2])
  assert.equal(partial.lastScannedAt, '2027-01-01T06:00:00.000Z')
  assert.equal(partial.tickets[0].tier, 'Sample GA')
  assert.equal(orders.find((o) => o.buyerName === 'Walkup')!.buyerEmail, null, 'made-up door emails are not shown')
})

serial('orders tab: checks in one ticket or the rest of an order, once, and never another event or a dead ticket', async () => {
  await resetDb()
  const made = await createTier({ slug: 'mine' })
  const other = await createTier({ slug: 'other' })
  const a = await order(made, 'Group', ['issued', 'issued', 'issued', 'void'])
  const b = await order(made, 'Refunded', ['issued'], { status: 'refunded' })
  const c = await order(other, 'Elsewhere', ['issued'])
  const door = await staffUser('door_staff', made.event.id)
  const staff = await staffUser('admin', null)
  const r = await routes()
  const state = async (id: string) => (await getPrisma().ticket.findUniqueOrThrow({ where: { id } })).status

  signedInAs = door.email
  assert.equal((await r.checkIn(made.event.id, { orderId: a.row.id })).status, 403)
  assert.equal(await state(a.tickets[0].id), 'issued')
  signedInAs = staff.email
  assert.equal((await r.checkIn(made.event.id, {})).status, 400)
  assert.equal((await r.checkIn(made.event.id, { orderId: c.row.id })).status, 404)
  assert.equal((await r.checkIn(made.event.id, { ticketId: c.tickets[0].id })).status, 404)
  assert.equal((await r.checkIn(made.event.id, { ticketId: a.tickets[3].id })).status, 404)
  assert.equal((await r.checkIn(made.event.id, { ticketId: b.tickets[0].id })).status, 404)
  assert.deepEqual([await state(c.tickets[0].id), await state(a.tickets[3].id), await state(b.tickets[0].id)], ['issued', 'void', 'issued'])

  const one = await (await r.checkIn(made.event.id, { ticketId: a.tickets[0].id })).json()
  assert.deepEqual([one.checkedIn, one.order.scannedCount, one.order.ticketCount], [[a.tickets[0].id], 1, 3])
  const first = await getPrisma().ticket.findUniqueOrThrow({ where: { id: a.tickets[0].id } })
  assert.equal(first.checkedInBy, staff.email)

  const again = await (await r.checkIn(made.event.id, { ticketId: a.tickets[0].id })).json()
  assert.deepEqual(again.checkedIn, [])
  assert.equal((await getPrisma().ticket.findUniqueOrThrow({ where: { id: a.tickets[0].id } })).checkedInAt?.getTime(), first.checkedInAt?.getTime(), 'the first scan time is kept')

  const rest = await (await r.checkIn(made.event.id, { orderId: a.row.id })).json()
  assert.deepEqual([rest.checkedIn.length, rest.order.scannedCount, rest.message], [2, 3, null])
  assert.equal(await state(a.tickets[3].id), 'void')
})

serial('orders tab: a closed scan window stops name check-ins too', async () => {
  await resetDb()
  const made = await createTier()
  await getPrisma().event.update({ where: { id: made.event.id }, data: { scanCutoffAt: new Date('2020-01-01T00:00:00Z') } })
  const a = await order(made, 'Late', ['issued', 'issued'])
  signedInAs = (await staffUser('admin', null)).email
  const res = await (await routes()).checkIn(made.event.id, { orderId: a.row.id })
  assert.equal(res.status, 409)
  assert.ok((await res.json()).error)
  assert.equal(await getPrisma().ticket.count({ where: { status: 'checked_in' } }), 0)
})

test('app: status, search, sort and time', () => {
  const mk = (buyerName: string, scannedCount: number, ticketCount: number, createdAt: string, lastScannedAt: string | null = null): DoorOrder => ({
    orderId: buyerName, orderNumber: `LNR-${buyerName.toUpperCase()}`, buyerName, buyerEmail: `${buyerName}@x.com`.toLowerCase(), avatarUrl: null, createdAt, lastScannedAt, ticketCount, scannedCount, tickets: [],
  })
  const orders = [
    mk('Bea', 0, 2, '2026-12-01T00:00:00Z'), mk('Al', 0, 1, '2026-12-05T00:00:00Z'),
    mk('Zoe', 1, 2, '2026-12-01T00:00:00Z', '2027-01-01T05:00:00Z'), mk('Cy', 2, 2, '2026-12-09T00:00:00Z', '2027-01-01T04:00:00Z'),
  ]
  const names = (...args: [Parameters<typeof visibleOrders>[1], string, Parameters<typeof visibleOrders>[3]]) => visibleOrders(orders, ...args).map((o) => o.buyerName)
  assert.deepEqual(orders.map(orderStatus), ['none', 'none', 'some', 'all'])
  assert.deepEqual(names('scanned', '', 'recent'), ['Zoe', 'Cy'])
  assert.deepEqual(names('scanned', '', 'name'), ['Cy', 'Zoe'])
  assert.deepEqual(names('not_scanned', '', 'recent'), ['Al', 'Bea'])
  assert.deepEqual(names('not_scanned', 'bea@x', 'recent'), ['Bea'])
  assert.deepEqual(names('not_scanned', '#lnr-al', 'recent'), ['Al'])
  assert.equal(shortWhen('2026-11-22T07:04:00Z', 'America/Chicago'), 'Nov 22, 1:04am')
})
