import './env'
import assert from 'node:assert/strict'
import test from 'node:test'
import { NextRequest } from 'next/server'
import { POST as postDuplicate } from '../../app/api/admin/events/[id]/duplicate/route'
import { packPriceLine, peoplePerPrice, priceBoxCents, priceBoxValue } from '../../lib/admin/tickets'
import { createSession, SESSION_COOKIE } from '../../lib/admin/auth'
import { getPrisma } from '../../lib/tickets/db'
import { createTier, resetDb, serial } from './helpers'

const pack = peoplePerPrice({ bundleSize: 2, admits: 2 })

test('typing 7 for a 2-pack saves 1400, and opening a 1600 one shows 8', () => {
  assert.equal(priceBoxCents('7', pack), 1400)
  assert.equal(packPriceLine(1400, pack), 'Customers pay $14.00 for the 2-pack')
  assert.equal(priceBoxValue(1600, pack), '8')
  assert.equal(priceBoxCents('7', peoplePerPrice({ bundleSize: 3 })), 2100)
  assert.equal(priceBoxCents('19.99', pack), 3998)
})

test('opening and saving without a change keeps the stored price', () => {
  for (const people of [1, 2, 3, 7]) {
    for (const cents of [0, 1, 1000, 1400, 1501, 1600, 3000]) assert.equal(priceBoxCents(priceBoxValue(cents, people), people, cents), cents)
  }
  assert.equal(priceBoxCents('9', pack, 1600), 1800)
})

test('singles, tables and free tickets work as before', () => {
  for (const tier of [{ bundleSize: 1, admits: 1 }, { bundleSize: null }, { bundleSize: 8, admits: 8, isTable: true }]) {
    const people = peoplePerPrice(tier)
    assert.equal(people, 1)
    assert.equal(priceBoxCents('150', people), 15000)
    assert.equal(priceBoxValue(15000, people), '150')
    assert.equal(packPriceLine(15000, people), null)
  }
  assert.equal(priceBoxCents('0', pack), 0)
  assert.equal(packPriceLine(0, pack), null)
  assert.equal(packPriceLine(NaN, pack), null)
})

serial('duplicating an event copies the 2-pack price exactly', async () => {
  await resetDb()
  const prisma = getPrisma()
  const { event, tier } = await createTier({ slug: 'bogo-copy' })
  await prisma.ticketType.update({ where: { id: tier.id }, data: { name: 'LADIES BOGO', priceCents: 1600, bundleSize: 2, admits: 2 } })
  const user = await prisma.adminUser.create({ data: { email: `bogo-${Date.now()}@x.com`, passwordHash: 'disabled:x', role: 'admin' } })
  const res = await postDuplicate(new NextRequest('http://localhost/x', { method: 'POST', headers: { cookie: `${SESSION_COOKIE}=${await createSession(user.id)}` } }), { params: Promise.resolve({ id: event.id }) })
  assert.equal(res.status, 201)
  const { id } = await res.json() as { id: string }
  assert.deepEqual((await prisma.ticketType.findMany({ where: { eventId: id } })).map((t) => [t.priceCents, t.bundleSize]), [[1600, 2]])
})
