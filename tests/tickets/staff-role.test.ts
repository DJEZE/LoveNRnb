import './env'
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { test } from 'node:test'
import { getPrisma } from '../../lib/tickets/db'
import { checkRole, clearRole, ROLE_TTL_MS, roleState, subscribeRole } from '../../mobile/src/lib/staff-role'
import { resetDb, serial } from './helpers'

// Stands in for Clerk and for the request's headers.
const clerk = { userId: null as string | null, authFails: false, userFails: false, email: '', status: 'verified', calls: 0 }
let bearer = false
const load = createRequire(__filename)
const stub = (name: string, exports: object) => {
  const p = load.resolve(name)
  load.cache[p] = { id: p, filename: p, loaded: true, children: [], paths: [], path: '', isPreloading: false, require: load, parent: null, exports } as unknown as NodeJS.Module
}
stub('@clerk/nextjs/server', {
  auth: async () => { if (clerk.authFails) throw new Error('auth down'); return { userId: clerk.userId } },
  currentUser: async () => {
    clerk.calls++
    await new Promise((r) => setTimeout(r, 5))
    if (clerk.userFails) throw new Error('Too Many Requests')
    return { emailAddresses: [{ emailAddress: clerk.email, verification: { status: clerk.status } }] }
  },
})
stub('next/headers', { headers: async () => new Headers(bearer ? { authorization: 'Bearer abc' } : {}) })
const as = (userId: string | null, over: Partial<typeof clerk> = {}) => { Object.assign(clerk, { userId, authFails: false, userFails: false, email: `${userId}@x.com`, status: 'verified', calls: 0, ...over }); bearer = true }

serial('role api: "fan" only when it is certain, and a failure is never "fan"', async () => {
  await resetDb()
  const prisma = getPrisma()
  const route = await import('../../app/api/mobile/me/role/route')
  const { requireStaff } = await import('../../lib/staff/role')
  const ask = async () => { const r = await route.GET(); return [r.status, (await r.json()).role] }
  const guard = async () => { const g = await requireStaff(['admin']); return g.ok ? 200 : g.status }
  await prisma.adminUser.create({ data: { email: 'boss@x.com', passwordHash: 'disabled:x', role: 'admin' } })
  await prisma.adminUser.create({ data: { email: 'crew@x.com', passwordHash: 'disabled:x', role: 'door_staff' } })
  await prisma.adminUser.create({ data: { email: 'gone@x.com', passwordHash: 'disabled:x', role: 'admin', isActive: false } })

  as('someone'); assert.deepEqual(await ask(), [200, 'fan'])
  as('gone'); assert.deepEqual([await ask(), await guard()], [[200, 'fan'], 403])
  as('crew'); assert.deepEqual([await ask(), await guard()], [[200, 'door_staff'], 403])
  as('boss2', { email: 'boss@x.com', status: 'unverified' }); assert.deepEqual([await ask(), await guard()], [[200, 'fan'], 403], 'an unverified email proves nothing')

  as(null); assert.deepEqual([await ask(), await guard()], [[401, undefined], 401], 'a token that did not pass')
  as(null, { authFails: true }); assert.deepEqual([await ask(), await guard()], [[503, undefined], 503])
  bearer = false; assert.deepEqual([await ask(), await guard()], [[401, undefined], 401], 'no token at all is signed out')
  as('boss', { userFails: true }); assert.deepEqual([await ask(), await guard()], [[503, undefined], 503])

  as('boss')
  assert.deepEqual(await Promise.all(Array.from({ length: 10 }, ask)), Array(10).fill([200, 'admin']))
  assert.equal(clerk.calls, 1, 'a burst is one call to Clerk')
  clerk.userFails = true
  assert.deepEqual([await ask(), await guard()], [[200, 'admin'], 200], 'the last minute of emails still counts')

  const real = prisma.adminUser.findMany
  Object.assign(prisma.adminUser, { findMany: async () => { throw new Error('db down') } })
  try { assert.deepEqual([await ask(), await guard()], [[503, undefined], 503]) } finally { Object.assign(prisma.adminUser, { findMany: real }) }
  await prisma.adminUser.update({ where: { email: 'boss@x.com' }, data: { isActive: false } })
  assert.deepEqual([await ask(), await guard()], [[200, 'fan'], 403], 'removing staff works right away')
})

test('app: one shared role check that failures and new screens cannot undo', async (t) => {
  t.mock.timers.enable({ apis: ['Date', 'setTimeout'], now: 1_000_000 })
  let calls = 0
  let changes = 0
  const ok = (role: 'admin' | 'door_staff' | 'fan') => async () => { calls++; return role }
  const fail = async () => { calls++; throw new Error('503') }
  const settle = async () => { for (let i = 0; i < 10; i++) await Promise.resolve() }
  subscribeRole(() => changes++)

  await Promise.all([checkRole('u1', fail), checkRole('u1', fail)])
  assert.deepEqual([calls, roleState().checkedAt, roleState().failed], [1, 0, true], 'no answer yet is not an answer')
  t.mock.timers.tick(3000); await settle()
  assert.equal(calls, 2, 'tries again by itself')

  calls = 0
  await Promise.all([1, 2, 3, 4].map(() => checkRole('u1', ok('admin'))))
  assert.deepEqual([calls, roleState().role, roleState().failed], [1, 'admin', false])
  t.mock.timers.tick(ROLE_TTL_MS - 1)
  await checkRole('u1', ok('fan'))
  assert.equal(calls, 1, 'moving between screens does not ask again')
  t.mock.timers.tick(1)
  await checkRole('u1', fail)
  assert.deepEqual([calls, roleState().role, roleState().failed], [2, 'admin', false], 'a failed check keeps the role')
  await checkRole('u1', ok('door_staff'))
  assert.equal(roleState().role, 'door_staff')

  let answer = (_: 'admin') => {}
  const slow = checkRole('u2', () => new Promise((r) => { answer = r }))
  assert.deepEqual([roleState().role, roleState().checkedAt], ['fan', 0], 'a new person never gets the last one’s role')
  clearRole()
  answer('admin'); await slow
  assert.deepEqual([roleState().userId, roleState().role], [null, 'fan'], 'a late answer after signing out is dropped')
  assert.ok(changes > 0)
})
