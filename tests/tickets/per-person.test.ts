import './env'
import assert from 'node:assert/strict'
import test from 'node:test'
import { loadPerPersonLimits, parsePerPersonLimit, perPersonLimitError, personKey, samePerson } from '../../lib/tickets/per-person'

test('one person is one inbox: plus tags, dots and googlemail do not make a new person', () => {
  assert.equal(personKey(' Jo.Smith+free1@Gmail.com '), 'josmith@gmail.com')
  assert.equal(personKey('josmith@googlemail.com'), 'josmith@gmail.com')
  assert.equal(personKey('a.b+x@yahoo.com'), 'a.b@yahoo.com', 'dots only count as the same for Gmail')
  assert.equal(samePerson({ email: 'Jo.Smith+2@gmail.com' }, { email: 'josmith@gmail.com' }), true)
  assert.equal(samePerson({ email: 'a@x.com', clerkUserId: 'u1' }, { email: 'b@y.com', clerkUserId: 'u1' }), true, 'same account')
  assert.equal(samePerson({ email: 'a@x.com' }, { email: 'b@x.com' }), false)
})

test('admin field: blank is no limit, 1 to 100 is a limit, anything else is refused', () => {
  assert.deepEqual(parsePerPersonLimit(''), { ok: true, limit: null })
  assert.deepEqual(parsePerPersonLimit(null), { ok: true, limit: null })
  assert.deepEqual(parsePerPersonLimit('1'), { ok: true, limit: 1 })
  assert.deepEqual(parsePerPersonLimit(3), { ok: true, limit: 3 })
  for (const bad of [0, -1, 1.5, 'abc', 101]) assert.deepEqual(parsePerPersonLimit(bad), { ok: false })
})

function fakeDb(opts: { bought?: { quantity: number; email: string; clerkUserId?: string | null }[]; holds?: { quantity: number; buyerEmail: string }[]; limits?: Record<string, number> }) {
  return {
    orderItem: { findMany: async () => (opts.bought ?? []).map((b) => ({ quantity: b.quantity, order: { email: b.email, clerkUserId: b.clerkUserId ?? null } })) },
    inventoryHold: { findMany: async () => opts.holds ?? [] },
    $queryRaw: async () => Object.entries(opts.limits ?? {}).map(([id, max_per_person]) => ({ id, max_per_person })),
  } as never
}
const base = { ticketTypeId: 't1', ticketName: 'Ladies Free', limit: 1, quantity: 1, email: 'jo@gmail.com', ownHoldKey: 'k_0', now: new Date() }

test('one free ticket per person: a first ticket is fine, a second order or a second ticket is refused', async () => {
  assert.equal(await perPersonLimitError(fakeDb({}), base), null)
  assert.match((await perPersonLimitError(fakeDb({}), { ...base, quantity: 2 })) ?? '', /Limit 1 per person for Ladies Free/)
  assert.match((await perPersonLimitError(fakeDb({ bought: [{ quantity: 1, email: 'J.o+again@gmail.com' }] }), base)) ?? '', /already have one/)
  assert.match((await perPersonLimitError(fakeDb({ holds: [{ quantity: 1, buyerEmail: 'jo@gmail.com' }] }), base)) ?? '', /Limit 1/)
  assert.match((await perPersonLimitError(fakeDb({ bought: [{ quantity: 1, email: 'other@yahoo.com', clerkUserId: 'acct1' }] }), { ...base, clerkUserId: 'acct1' })) ?? '', /Limit 1/)
})

test('other people are not counted, and a bigger limit leaves room', async () => {
  assert.equal(await perPersonLimitError(fakeDb({ bought: [{ quantity: 1, email: 'someone@gmail.com' }] }), base), null)
  assert.equal(await perPersonLimitError(fakeDb({ bought: [{ quantity: 1, email: 'jo@gmail.com' }] }), { ...base, limit: 2 }), null)
  assert.match((await perPersonLimitError(fakeDb({ bought: [{ quantity: 2, email: 'jo@gmail.com' }] }), { ...base, limit: 2 })) ?? '', /Limit 2 per person/)
})

test('limits are read from the database, and a missing column means no limit', async () => {
  assert.deepEqual([...(await loadPerPersonLimits(fakeDb({ limits: { t1: 1 } }), ['t1', 't2']))], [['t1', 1]])
  const broken = { $queryRaw: async () => { throw new Error('column "max_per_person" does not exist') } } as never
  assert.equal((await loadPerPersonLimits(broken, ['t1'])).size, 0)
})
