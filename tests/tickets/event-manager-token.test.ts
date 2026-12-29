import './env'
import assert from 'node:assert/strict'
import crypto from 'node:crypto'
import { readFileSync, readdirSync } from 'node:fs'
import path from 'node:path'
import test from 'node:test'
import { NextRequest } from 'next/server'
import { POST as postDuplicate } from '../../app/api/admin/events/[id]/duplicate/route'
import { POST as postPublish } from '../../app/api/admin/events/[id]/publish/route'
import { GET as getCustomers } from '../../app/api/admin/customers/route'
import { GET as getEvents } from '../../app/api/admin/events/route'
import { GET as getVenues } from '../../app/api/admin/venues/route'
import { createSession, SESSION_COOKIE, verifyEventManagerAuth } from '../../lib/admin/auth'
import { customDoorTicketTypeId } from '../../lib/tickets/door-custom'
import { getPrisma } from '../../lib/tickets/db'
import { createTier, resetDb, serial } from './helpers'

const TOKEN = crypto.randomBytes(32).toString('hex')
const request = (headers: Record<string, string> = {}, method = 'GET') =>
  new NextRequest('http://localhost/api/admin/x', { method, headers, ...(method === 'POST' ? { body: '{}' } : {}) })
const bearer = (token: string, method = 'GET') => request({ authorization: `Bearer ${token}` }, method)
const byId = (id: string) => ({ params: Promise.resolve({ id }) })

async function withToken(value: string | undefined, run: () => Promise<void>) {
  const before = process.env.EVENT_MANAGER_API_TOKEN
  if (value === undefined) delete process.env.EVENT_MANAGER_API_TOKEN
  else process.env.EVENT_MANAGER_API_TOKEN = value
  try {
    await run()
  } finally {
    if (before === undefined) delete process.env.EVENT_MANAGER_API_TOKEN
    else process.env.EVENT_MANAGER_API_TOKEN = before
  }
}

serial('the token must match exactly, and is off when unset or too short', async () => {
  await resetDb()
  await withToken(TOKEN, async () => {
    assert.equal(await verifyEventManagerAuth(bearer(TOKEN)), true)
    for (const bad of [TOKEN.slice(1), `${TOKEN}0`, `${TOKEN.slice(0, -1)}x`, 'é'.repeat(32)]) {
      const req = { headers: { get: () => `Bearer ${bad}` }, cookies: { get: () => undefined } } as unknown as NextRequest
      assert.equal(await verifyEventManagerAuth(req), false)
    }
    assert.equal(await verifyEventManagerAuth(request()), false)
    assert.equal(await verifyEventManagerAuth(request({ authorization: TOKEN })), false)
    assert.equal(await verifyEventManagerAuth(request({ cookie: `${SESSION_COOKIE}=${TOKEN}` })), false)
  })
  await withToken('', async () => assert.equal(await verifyEventManagerAuth(bearer('')), false))
  await withToken(undefined, async () => assert.equal(await verifyEventManagerAuth(bearer(TOKEN)), false))
  await withToken('a'.repeat(31), async () => assert.equal(await verifyEventManagerAuth(bearer('a'.repeat(31))), false))
})

serial('the admin login still works, and door staff are still refused', async () => {
  await resetDb()
  for (const [role, allowed] of [['admin', true], ['door_staff', false]] as const) {
    const user = await getPrisma().adminUser.create({ data: { email: `${role}-${crypto.randomUUID()}@x.com`, passwordHash: 'disabled:x', role } })
    const cookie = await createSession(user.id)
    assert.equal(await verifyEventManagerAuth(request({ cookie: `${SESSION_COOKIE}=${cookie}` })), allowed)
  }
})

serial('the token opens event setup but not customers or publishing', async () => {
  await resetDb()
  const { event } = await createTier({ slug: 'token-scope' })
  await withToken(TOKEN, async () => {
    assert.equal((await getEvents(bearer(TOKEN))).status, 200)
    assert.equal((await getVenues(bearer(TOKEN))).status, 200)
    assert.equal((await getVenues(request())).status, 401)
    assert.equal((await getCustomers(bearer(TOKEN))).status, 401)
    assert.equal((await postPublish(bearer(TOKEN, 'POST'), byId(event.id))).status, 401)
  })
})

test('only the event setup routes accept the token', () => {
  const root = path.join(process.cwd(), 'app/api')
  const accepting = readdirSync(root, { recursive: true, encoding: 'utf8' })
    .filter((file) => file.endsWith('route.ts') && readFileSync(path.join(root, file), 'utf8').includes('verifyEventManagerAuth'))
    .sort()
  assert.deepEqual(accepting, [
    'admin/events/[id]/duplicate/route.ts', 'admin/events/[id]/hosts/route.ts', 'admin/events/[id]/route.ts', 'admin/events/route.ts',
    'admin/hosts/route.ts',
    'admin/performers/[id]/route.ts', 'admin/performers/reorder/route.ts', 'admin/performers/route.ts',
    'admin/places/autocomplete/route.ts', 'admin/places/details/route.ts',
    'admin/promo-codes/route.ts',
    'admin/ticket-groups/[id]/route.ts', 'admin/ticket-groups/reorder/route.ts', 'admin/ticket-groups/route.ts',
    'admin/ticket-types/[id]/route.ts', 'admin/ticket-types/route.ts',
    'admin/upload/route.ts', 'admin/venues/route.ts',
  ])
})

serial('a duplicate keeps brand, hosts, groups and tier order, and leaves the original alone', async () => {
  await resetDb()
  const prisma = getPrisma()
  {
    const file = path.join(process.cwd(), 'prisma/migrations/20261224000000_event_hosts/migration.sql')
    const sql = readFileSync(file, 'utf8').replace(/^--.*$/gm, '')
    for (const statement of sql.split(';')) if (statement.trim()) await prisma.$executeRawUnsafe(statement)
  }
  const { event, tier } = await createTier({ slug: 'dup-source' })
  await prisma.event.update({ where: { id: event.id }, data: { brand: 'collab' } })
  await prisma.$executeRaw`DELETE FROM event_host_links WHERE event_id = ${event.id}`
  await prisma.$executeRaw`INSERT INTO event_host_links (event_id, host_id, role, position) VALUES
    (${event.id}, 'host_djeze_and_friends', 'primary', 0), (${event.id}, 'host_off_the_wall', 'cohost', 1)`
  const ga = await prisma.ticketGroup.create({ data: { eventId: event.id, name: 'GA', sortOrder: 2 } })
  const vip = await prisma.ticketGroup.create({ data: { eventId: event.id, name: 'VIP', description: 'Tables', sortOrder: 1, isHidden: true } })
  const base = { eventId: event.id, kind: tier.kind, priceCents: 2000, inventoryCap: 10, admits: 1, maxPerOrder: 4 }
  const early = await prisma.ticketType.update({ where: { id: tier.id }, data: { name: 'Early', groupId: ga.id, soldCount: 3 } })
  const second = await prisma.ticketType.create({ data: { ...base, name: 'Second', groupId: ga.id, releasesAfterTypeId: early.id } })
  await prisma.ticketType.create({ data: { ...base, name: 'Final', releasesAfterTypeId: second.id } })
  await prisma.ticketType.create({ data: { ...base, name: 'Table', groupId: vip.id, releasesAfterTypeId: 'gone' } })
  await prisma.ticketType.create({ data: { ...base, id: customDoorTicketTypeId(event.id), name: 'Door Custom Ticket' } })

  const load = (id: string) => prisma.event.findUniqueOrThrow({
    where: { id }, include: { ticketTypes: { orderBy: { id: 'asc' } }, ticketGroups: { orderBy: { sortOrder: 'asc' } } },
  })
  const links = (id: string) => prisma.$queryRaw<unknown[]>`SELECT host_id, role, position FROM event_host_links WHERE event_id = ${id} ORDER BY position`
  const hostCount = async () => (await prisma.$queryRaw<{ n: number }[]>`SELECT count(*)::int AS n FROM event_hosts`)[0].n
  const [before, hostsBefore] = [await load(event.id), await hostCount()]

  let copyId = ''
  await withToken(TOKEN, async () => {
    const res = await postDuplicate(bearer(TOKEN, 'POST'), byId(event.id))
    assert.equal(res.status, 201)
    copyId = ((await res.json()) as { id: string }).id
  })

  const copy = await load(copyId)
  assert.deepEqual([copy.brand, copy.status, copy.salesMode, copy.confirmation], ['collab', 'draft', 'off', 'unconfirmed'])
  assert.deepEqual(await links(copyId), await links(event.id))
  assert.equal((await links(copyId)).length, 2)
  assert.equal(await hostCount(), hostsBefore)

  assert.deepEqual(copy.ticketGroups.map((g) => [g.name, g.description, g.sortOrder, g.isHidden]), [['VIP', 'Tables', 1, true], ['GA', null, 2, false]])
  const named = (name: string) => copy.ticketTypes.find((t) => t.name === name)!
  const groupOf = (name: string) => copy.ticketGroups.find((g) => g.id === named(name).groupId)?.name ?? null
  assert.equal(copy.ticketTypes.length, 4)
  assert.deepEqual(['Early', 'Second', 'Final', 'Table'].map(groupOf), ['GA', 'GA', null, 'VIP'])
  assert.equal(named('Early').releasesAfterTypeId, null)
  assert.equal(named('Second').releasesAfterTypeId, named('Early').id)
  assert.equal(named('Final').releasesAfterTypeId, named('Second').id)
  assert.equal(named('Table').releasesAfterTypeId, null)
  assert.ok(copy.ticketTypes.every((t) => t.soldCount === 0))

  assert.deepEqual(await load(event.id), before)
  await prisma.$executeRaw`DELETE FROM event_host_links WHERE event_id IN (${event.id}, ${copyId})`
})
