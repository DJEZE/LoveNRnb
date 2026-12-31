import assert from 'node:assert/strict'
import { test } from 'node:test'
import { QUOTE_TIMEOUT_MS, cartKey, createQuoter, estimateCents } from '../../mobile/src/lib/door-quote'

const tiers = [{ id: 'eb', allInLabel: '$13.19' }, { id: 'bogo', allInLabel: '$21.94' }, { id: 'free', allInLabel: 'Free' }, { id: 'vip', allInLabel: '$1,250.50' }]
const cart = (...items: [string, number][]) => items.map(([ticketTypeId, quantity]) => ({ ticketTypeId, quantity }))
const flush = async () => { for (let i = 0; i < 10; i++) await Promise.resolve() }

test('the estimate is the all-in prices on screen times quantity', () => {
  assert.equal(estimateCents(cart(['eb', 1]), tiers), 1319)
  assert.equal(estimateCents(cart(['eb', 2], ['bogo', 1], ['free', 3]), tiers), 1319 * 2 + 2194)
  assert.equal(estimateCents(cart(['vip', 1]), tiers), 125050)
  assert.equal(estimateCents(cart(['gone', 1]), tiers), null)
})

test('the same tickets in any order are one cart', () => {
  assert.equal(cartKey(cart(['b', 1], ['a', 2])), cartKey(cart(['a', 2], ['b', 1])))
  assert.notEqual(cartKey(cart(['a', 1])), cartKey(cart(['a', 2])))
})

test('asking twice for a cart on its way sends one request', async () => {
  let calls = 0
  const quoter = createQuoter(async () => { calls += 1; return calls })
  assert.deepEqual(await Promise.all([quoter(cart(['a', 1])), quoter(cart(['a', 1]))]), [1, 1])
  assert.equal(await quoter(cart(['a', 1])), 2)
})

test('a quote is stopped after 6 seconds and tried once more', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] })
  const signals: AbortSignal[] = []
  const slow = createQuoter((_, signal) => { signals.push(signal); return new Promise<number>(() => {}) })
  const failed = assert.rejects(slow(cart(['a', 1])), /too long/)
  t.mock.timers.tick(QUOTE_TIMEOUT_MS - 1); await flush()
  assert.equal(signals.length, 1)
  t.mock.timers.tick(1); await flush()
  assert.equal(signals.length, 2)
  assert.equal(signals[0].aborted, true)
  t.mock.timers.tick(QUOTE_TIMEOUT_MS)
  await failed
  assert.equal(signals.length, 2)
})

test('a dropped connection is retried, a clear no from the server is not', async () => {
  let calls = 0
  assert.equal(await createQuoter(async () => { calls += 1; if (calls === 1) throw new Error('Network request failed'); return 1319 })(cart(['a', 1])), 1319)
  calls = 0
  await assert.rejects(createQuoter(async () => { calls += 1; throw Object.assign(new Error('Ticket not found'), { status: 404 }) })(cart(['a', 1])), /not found/)
  assert.equal(calls, 1)
})
