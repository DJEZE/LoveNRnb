import './env'
import assert from 'node:assert/strict'
import test from 'node:test'
import {
  PLATFORM_DOLLARS_PER_TICKET,
  STRIPE_FIXED_DOLLARS,
  STRIPE_PERCENT,
  buyerFeeQuote,
} from '../../lib/tickets/buyer-fee'
import { createTicketCheckout } from '../../lib/tickets/checkout'
import { getPrisma } from '../../lib/tickets/db'
import { fulfillPaidSession } from '../../lib/tickets/fulfill'
import { checkoutLineItems } from '../../lib/tickets/payments'
import { capturingSender, createTier, fakePayments, paidSession, resetDb, serial } from './helpers'

test('one $20 ticket is $23.48 and one $45 ticket is $49.23', () => {
  assert.equal(STRIPE_PERCENT, 0.029)
  assert.equal(STRIPE_FIXED_DOLLARS, 0.3)
  assert.equal(PLATFORM_DOLLARS_PER_TICKET, 2.5)
  assert.deepEqual(buyerFeeQuote(2000, 1), {
    subtotalCents: 2000,
    ticketCount: 1,
    feeCents: 348,
    totalCents: 2348,
  })
  assert.deepEqual(buyerFeeQuote(4500, 1), {
    subtotalCents: 4500,
    ticketCount: 1,
    feeCents: 423,
    totalCents: 4923,
  })
})

test('the order total is rounded once, so two tickets are not twice one ticket', () => {
  const one = buyerFeeQuote(2000, 1)
  const two = buyerFeeQuote(4000, 2)
  assert.equal(one.totalCents, 2348)
  assert.equal(two.totalCents, 4665)
  assert.equal(two.feeCents, 665)
  assert.notEqual(two.totalCents, one.totalCents * 2)
  assert.deepEqual(buyerFeeQuote(0, 3), {
    subtotalCents: 0,
    ticketCount: 3,
    feeCents: 0,
    totalCents: 0,
  })
  assert.throws(() => buyerFeeQuote(100, 0), /at least one ticket/)
})

test('bundles, a VIP table, and a promo use the same per-order total', () => {
  const bogo = buyerFeeQuote(3000, 2)
  assert.equal(bogo.totalCents, 3635)
  assert.equal(bogo.feeCents, 635)
  const couples = buyerFeeQuote(3500, 2)
  assert.equal(couples.totalCents, 4150)
  assert.equal(couples.feeCents, 650)
  const table = buyerFeeQuote(15000, 6)
  assert.equal(table.totalCents, 17024)
  assert.equal(table.feeCents, 2024)
  const twoTables = buyerFeeQuote(30000, 12)
  assert.equal(twoTables.totalCents, 34016)
  assert.equal(twoTables.feeCents, 4016)
  const percentOff = buyerFeeQuote(2000 - Math.floor(2000 * 10 / 100), 1)
  assert.equal(percentOff.totalCents, 2142)
  assert.equal(percentOff.feeCents, 342)
  const fiveOff = buyerFeeQuote(4500 - 500, 1)
  assert.equal(fiveOff.totalCents, 4408)
  assert.equal(fiveOff.feeCents, 408)
})

test('one $23 ticket totals $26.57 and the fee is $3.57', () => {
  assert.deepEqual(buyerFeeQuote(2300, 1), {
    subtotalCents: 2300,
    ticketCount: 1,
    feeCents: 357,
    totalCents: 2657,
  })
  const two = buyerFeeQuote(4600, 2)
  assert.equal(two.totalCents, 5283)
  assert.equal(two.feeCents, 683)
})

test('the service fee is its own Stripe line and is omitted when it is zero', () => {
  const lines = checkoutLineItems({
    eventName: 'SAMPLE EVENT - not real',
    currency: 'usd',
    sample: true,
    feeCents: 357,
    lines: [{ name: 'GA', unitAmountCents: 2300, quantity: 1 }],
  })
  assert.equal(lines.length, 2)
  assert.equal(lines[0]?.price_data?.unit_amount, 2300)
  assert.equal(lines[1]?.quantity, 1)
  assert.equal(lines[1]?.price_data?.unit_amount, 357)
  assert.equal(lines[1]?.price_data?.product_data?.name, 'Service fee (incl. sales tax)')
  const free = checkoutLineItems({
    eventName: 'SAMPLE EVENT - not real',
    currency: 'usd',
    sample: false,
    feeCents: 0,
    lines: [{ name: 'GA', unitAmountCents: 0, quantity: 1 }],
  })
  assert.equal(free.length, 1)
})

serial('checkout sends the fee to Stripe and the paid order stores it', async () => {
  await resetDb()
  const { tier } = await createTier({ priceCents: 2300, cap: 4 })
  const payments = fakePayments()
  const seen: number[] = []
  const result = await createTicketCheckout({
    ticketTypeId: tier.id,
    quantity: 1,
    name: 'Buyer',
    email: 'buyer-fee@example.com',
    idempotencyKey: 'buyer-fee-order-1',
    rateSubject: 'buyer-fee-ip',
  }, {
    payments: {
      ...payments.payments,
      async createCheckoutSession(input) {
        seen.push(input.feeCents)
        return payments.payments.createCheckoutSession(input)
      },
    },
  })
  assert.equal(result.ok, true)
  assert.deepEqual(seen, [357])
  const hold = await getPrisma().inventoryHold.findFirstOrThrow({ where: { ticketTypeId: tier.id } })
  const mail = capturingSender()
  await fulfillPaidSession(paidSession(hold), { payments: payments.payments, sender: mail.sender })
  const order = await getPrisma().order.findFirstOrThrow({ where: { holdId: hold.id } })
  assert.equal(order.faceCents, 2300)
  assert.equal(order.buyerFeeCents, 357)
  assert.equal(order.totalCents, 2657)
})
