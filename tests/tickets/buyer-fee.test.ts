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

test('one $23 ticket totals $26.06 and the fee is $3.06', () => {
  assert.equal(STRIPE_PERCENT, 0.029)
  assert.equal(STRIPE_FIXED_DOLLARS, 0.3)
  assert.equal(PLATFORM_DOLLARS_PER_TICKET, 2)
  assert.deepEqual(buyerFeeQuote(2300, 1), {
    subtotalCents: 2300,
    ticketCount: 1,
    feeCents: 306,
    totalCents: 2606,
  })
})

test('a free order has no fee, and each extra ticket adds $2 before the Stripe percent', () => {
  assert.deepEqual(buyerFeeQuote(0, 3), {
    subtotalCents: 0,
    ticketCount: 3,
    feeCents: 0,
    totalCents: 0,
  })
  const two = buyerFeeQuote(4600, 2)
  assert.equal(two.totalCents, 5181)
  assert.equal(two.feeCents, 581)
  assert.throws(() => buyerFeeQuote(100, 0), /at least one ticket/)
})

test('the service fee is its own Stripe line and is omitted when it is zero', () => {
  const lines = checkoutLineItems({
    eventName: 'SAMPLE EVENT - not real',
    currency: 'usd',
    sample: true,
    feeCents: 306,
    lines: [{ name: 'GA', unitAmountCents: 2300, quantity: 1 }],
  })
  assert.equal(lines.length, 2)
  assert.equal(lines[0]?.price_data?.unit_amount, 2300)
  assert.equal(lines[1]?.quantity, 1)
  assert.equal(lines[1]?.price_data?.unit_amount, 306)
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
  assert.deepEqual(seen, [306])
  const hold = await getPrisma().inventoryHold.findFirstOrThrow({ where: { ticketTypeId: tier.id } })
  const mail = capturingSender()
  await fulfillPaidSession(paidSession(hold), { payments: payments.payments, sender: mail.sender })
  const order = await getPrisma().order.findFirstOrThrow({ where: { holdId: hold.id } })
  assert.equal(order.faceCents, 2300)
  assert.equal(order.buyerFeeCents, 306)
  assert.equal(order.totalCents, 2606)
})
