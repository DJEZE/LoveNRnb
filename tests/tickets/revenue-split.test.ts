import './env'
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { splitRevenue, type MoneyOrder } from '../../lib/admin/revenue'

const order = (over: Partial<MoneyOrder>): MoneyOrder => ({ faceCents: 2000, discountCents: 0, buyerFeeCents: 349, taxCents: 0, totalCents: 2349, refundedCents: 0, ...over })
const addsUp = (orders: MoneyOrder[]) => {
  const s = splitRevenue(orders)
  assert.equal(s.ticketRevenueCents + s.ticketingFeesCents + s.taxCents, s.grossCollectedCents)
  return [s.ticketRevenueCents, s.ticketingFeesCents, s.taxCents, s.grossCollectedCents]
}

test('revenue split: tickets, fees and tax are separate and add up to what was collected', () => {
  assert.deepEqual(addsUp([]), [0, 0, 0, 0])
  assert.deepEqual(addsUp([order({})]), [2000, 349, 0, 2349])
  assert.deepEqual(addsUp([order({ discountCents: 500, totalCents: 1849 })]), [1500, 349, 0, 1849], 'a discount comes off tickets')
  assert.deepEqual(addsUp([order({ taxCents: 100, totalCents: 2449 })]), [2000, 349, 100, 2449])
  assert.deepEqual(addsUp([order({ faceCents: 0, buyerFeeCents: 0, totalCents: 0 })]), [0, 0, 0, 0], 'a free ticket')
})

test('revenue split: refunds', () => {
  assert.deepEqual(addsUp([order({ refundedCents: 2349 })]), [0, 0, 0, 0], 'a full refund leaves no ticket money and no fee')
  assert.deepEqual(addsUp([order({ faceCents: 4000, buyerFeeCents: 698, totalCents: 4698, refundedCents: 2349 })]), [2000, 349, 0, 2349], 'one of two tickets refunded')
  for (let refundedCents = 0; refundedCents <= 2449; refundedCents += 7) {
    assert.ok(addsUp([order({ taxCents: 100, totalCents: 2449, refundedCents })]).every((n) => n >= 0))
  }
})
