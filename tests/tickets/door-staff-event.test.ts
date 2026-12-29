import './env'
import assert from 'node:assert/strict'
import crypto from 'node:crypto'
import { createRequire } from 'node:module'
import { NextRequest } from 'next/server'
import { createSession, SESSION_COOKIE } from '../../lib/admin/auth'
import { getPrisma } from '../../lib/tickets/db'
import { loadSigningKeys, signTicketToken } from '../../lib/tickets/qr'
import { createTier, resetDb, serial } from './helpers'

// Signs the "app user" in as whoever the test says, in place of Clerk.
let signedInAs: string | null = null
const load = createRequire(__filename)
const clerkPath = load.resolve('@clerk/nextjs/server')
load.cache[clerkPath] = {
  id: clerkPath, filename: clerkPath, loaded: true, children: [], paths: [], path: '', isPreloading: false, require: load, parent: null,
  exports: { auth: async () => ({ userId: signedInAs }), currentUser: async () => signedInAs && { emailAddresses: [{ emailAddress: signedInAs, verification: { status: 'verified' } }] } },
} as unknown as NodeJS.Module

const post = (body: unknown, cookie?: string) => new NextRequest('http://localhost/x', {
  method: 'POST', body: JSON.stringify(body), headers: { 'content-type': 'application/json', ...(cookie ? { cookie: `${SESSION_COOKIE}=${cookie}` } : {}) },
})
const byId = (id: string) => ({ params: Promise.resolve({ id }) })

async function user(role: string, eventId: string | null) {
  return getPrisma().adminUser.create({ data: { email: `${role}-${crypto.randomUUID()}@x.com`, passwordHash: 'disabled:x', role, eventId } })
}

async function ticketFor(made: Awaited<ReturnType<typeof createTier>>) {
  const prisma = getPrisma()
  const order = await prisma.order.create({
    data: { publicNumber: `T-${crypto.randomUUID()}`, eventId: made.event.id, email: 'g@example.com', name: 'Guest', status: 'paid', faceCents: 0, totalCents: 0 },
  })
  const item = await prisma.orderItem.create({ data: { orderId: order.id, ticketTypeId: made.tier.id, quantity: 1, admits: 1, unitPriceCents: 0, lineTotalCents: 0 } })
  const ticket = await prisma.ticket.create({
    data: { eventId: made.event.id, orderId: order.id, orderItemId: item.id, ticketTypeId: made.tier.id, ownerEmail: 'g@example.com', ownerName: 'Guest' },
  })
  const keys = loadSigningKeys()
  return { ticket, token: signTicketToken({ tid: ticket.id, eid: made.event.id, v: 1, kid: keys.kid }, keys) }
}

serial('door endpoints: door staff only reach their one event, unassigned staff reach none, admins reach all', async () => {
  await resetDb()
  const events = await import('../../app/api/mobile/door/events/route')
  const tickets = await import('../../app/api/mobile/door/events/[id]/tickets/route')
  const scan = await import('../../app/api/mobile/door/scan/route')
  const sync = await import('../../app/api/mobile/door/sync/route')
  const pay = await import('../../app/api/terminal/payment-intent/route')
  const token = await import('../../app/api/terminal/connection-token/route')
  const receipt = await import('../../app/api/terminal/receipt/route')

  const mine = await createTier({ slug: 'mine' })
  const other = await createTier({ slug: 'other' })
  const mineT = await ticketFor(mine)
  const otherT = await ticketFor(other)
  const staff = await user('door_staff', mine.event.id)
  const unassigned = await user('door_staff', null)
  const admin = await user('admin', null)
  const listed = async () => ((await (await events.GET()).json()).events as { id: string }[]).map((e) => e.id)
  const isOpen = async (eventId: string) => ({
    tickets: (await tickets.GET(new Request('http://localhost/x'), byId(eventId))).status,
    sync: (await sync.POST(post({ eventId, scans: [] }))).status,
    // No items: a 400 means it got past the event check, and nothing is charged.
    pay: (await pay.POST(post({ eventId, items: [], idempotencyKey: 'sale-key-123' }))).status !== 403,
    custom: (await pay.POST(post({ eventId, custom: { amountCents: 1 }, idempotencyKey: 'sale-key-123' }))).status !== 403,
  })
  const open = { tickets: 200, sync: 200, pay: true, custom: true }
  const scanOnly = { tickets: 200, sync: 200, pay: false, custom: false }
  const shut = { tickets: 403, sync: 403, pay: false, custom: false }

  signedInAs = null
  assert.equal((await events.GET()).status, 401)

  signedInAs = unassigned.email
  assert.deepEqual(await listed(), [])
  assert.deepEqual(await isOpen(mine.event.id), shut)
  assert.equal((await scan.POST(post({ eventId: mine.event.id, token: mineT.token }))).status, 403)

  signedInAs = staff.email
  assert.deepEqual(await listed(), [mine.event.id])
  assert.deepEqual(await isOpen(mine.event.id), scanOnly, 'door staff can scan, never sell')
  assert.equal((await token.POST()).status, 403)
  assert.equal((await receipt.POST(post({}))).status, 403)
  assert.deepEqual(await isOpen(other.event.id), shut)
  assert.equal((await scan.POST(post({ eventId: other.event.id, token: otherT.token }))).status, 403)
  const wrong = await scan.POST(post({ eventId: mine.event.id, token: otherT.token }))
  assert.equal(wrong.status, 403)
  assert.equal((await wrong.json()).reason, 'wrong_event')
  const fake = await scan.POST(post({ eventId: mine.event.id, token: 'nonsense' }))
  assert.equal(fake.status, 200, 'a fake code still reads as "not valid"')
  assert.equal((await fake.json()).ok, false)
  assert.equal((await (await scan.POST(post({ eventId: mine.event.id, token: mineT.token }))).json()).ok, true)
  assert.equal((await getPrisma().ticket.findUniqueOrThrow({ where: { id: otherT.ticket.id } })).status, 'issued')

  signedInAs = admin.email
  assert.deepEqual((await listed()).sort(), [mine.event.id, other.event.id].sort())
  assert.deepEqual(await isOpen(other.event.id), open)
  assert.equal((await (await scan.POST(post({ eventId: other.event.id, token: otherT.token }))).json()).ok, true)

  // Removing the event leaves the person with no event, never with all of them.
  const gone = await getPrisma().event.create({ data: { ...(({ id: _id, ...rest }) => rest)(other.event), slug: 'gone' } })
  await getPrisma().adminUser.update({ where: { id: staff.id }, data: { eventId: gone.id } })
  await getPrisma().event.delete({ where: { id: gone.id } })
  signedInAs = staff.email
  assert.deepEqual(await listed(), [])
  assert.deepEqual(await isOpen(mine.event.id), shut)
})

serial('admin: adding door staff needs a real event, and a new one replaces the old', async () => {
  await resetDb()
  const route = await import('../../app/api/admin/door-staff/route')
  const one = await createTier({ slug: 'one' })
  const two = await createTier({ slug: 'two' })
  await createTier({ slug: 'draft', status: 'draft' })
  const admin = await user('admin', null)
  const cookie = await createSession(admin.id)
  const email = `crew-${crypto.randomUUID()}@x.com`
  const add = async (body: object) => (await route.POST(post({ action: 'add', email, ...body }, cookie))).status
  const saved = () => getPrisma().adminUser.findUnique({ where: { email } })

  assert.equal((await route.POST(post({ action: 'add', email, eventId: one.event.id }))).status, 401)
  assert.equal(await add({}), 400)
  assert.equal(await add({ eventId: 'nope' }), 404)
  assert.equal(await saved(), null)
  assert.equal(await add({ eventId: one.event.id }), 200)
  assert.equal((await saved())?.eventId, one.event.id)
  await route.POST(post({ action: 'remove', id: (await saved())!.id }, cookie))
  assert.equal((await saved())?.isActive, false)
  assert.equal(await add({ eventId: two.event.id }), 200)
  assert.deepEqual([(await saved())?.eventId, (await saved())?.isActive], [two.event.id, true])
  assert.equal(await add({ email: admin.email, eventId: one.event.id }), 409)
  assert.equal((await getPrisma().adminUser.findUniqueOrThrow({ where: { id: admin.id } })).eventId, null)

  const list = await (await route.GET(new NextRequest('http://localhost/x', { headers: { cookie: `${SESSION_COOKIE}=${cookie}` } }))).json()
  const row = list.staff.find((r: { email: string }) => r.email === email)
  assert.equal(row.eventId, two.event.id)
  assert.equal(row.event.name, two.event.name)
  assert.ok(row.event.startsAt)
  assert.deepEqual(list.events.map((e: { id: string }) => e.id).sort(), [one.event.id, two.event.id].sort())
})
