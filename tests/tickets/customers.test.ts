import './env'
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { parsePublicCheckout, buyerForOrder } from '../../lib/tickets/buyer'
import {
  aggregateCustomers,
  customersToCsv,
  filterCustomers,
  sortCustomers,
  type CustomerOrder,
} from '../../lib/tickets/customers'
import { getPrisma } from '../../lib/tickets/db'
import { processTicketWebhook } from '../../lib/tickets/webhook'
import { buyer, capturingSender, createTier, fakePayments, paidSession, resetDb, serial } from './helpers'

function order(overrides: Partial<CustomerOrder> & Pick<CustomerOrder, 'email' | 'totalCents'>): CustomerOrder {
  return {
    name: '',
    phone: null,
    buyerFirstName: null,
    buyerLastName: null,
    buyerPhone: null,
    buyerGender: null,
    status: 'paid',
    refundedCents: 0,
    paidAt: new Date('2099-01-01T00:00:00.000Z'),
    createdAt: new Date('2099-01-01T00:00:00.000Z'),
    kinds: ['ga'],
    ...overrides,
  }
}

test('a free order asks for the same contact fields as a paid order', () => {
  const missingPhone = parsePublicCheckout({
    firstName: 'Ada',
    lastName: 'Lovelace',
    email: 'ada@example.com',
    phone: '   ',
    gender: 'FEMALE',
  })
  assert.equal(missingPhone.ok, false)
  if (!missingPhone.ok) assert.match(missingPhone.error, /phone/)

  const missingGender = parsePublicCheckout({
    firstName: 'Ada',
    lastName: 'Lovelace',
    email: 'Ada@Example.com',
    phone: '555-0100',
    gender: null,
  })
  assert.equal(missingGender.ok, false)
  if (!missingGender.ok) assert.match(missingGender.error, /gender/i)

  const free = parsePublicCheckout({
    firstName: 'Ada',
    lastName: 'Lovelace',
    email: 'Ada@Example.com',
    phone: '555-0100',
    gender: 'FEMALE',
  })
  assert.equal(free.ok, true)
  if (free.ok) {
    assert.equal(free.buyer.email, 'ada@example.com')
    assert.equal(free.buyer.gender, 'FEMALE')
    assert.equal(free.buyer.phone, '555-0100')
  }
  const badGender = parsePublicCheckout({
    firstName: 'Ada',
    lastName: 'Lovelace',
    email: 'ada@example.com',
    phone: '555-0100',
    gender: 'other',
  })
  assert.equal(badGender.ok, false)
  const retired = parsePublicCheckout({
    firstName: 'Ada',
    lastName: 'Lovelace',
    email: 'ada@example.com',
    phone: '555-0100',
    gender: 'NON_BINARY',
  })
  assert.equal(retired.ok, false)
})

test('customers combine orders by email, drop full refunds, and keep comp spend at zero', () => {
  const rows = aggregateCustomers([
    order({
      email: 'Ada@Example.com',
      buyerFirstName: 'Ada',
      buyerLastName: 'Lovelace',
      buyerPhone: '555-0100',
      buyerGender: 'FEMALE',
      totalCents: 2606,
      paidAt: new Date('2099-01-01T00:00:00.000Z'),
    }),
    order({
      email: 'ada@example.com',
      totalCents: 5000,
      refundedCents: 1000,
      status: 'partially_refunded',
      paidAt: new Date('2099-02-01T00:00:00.000Z'),
      name: '',
    }),
    order({
      email: 'ada@example.com',
      totalCents: 3000,
      refundedCents: 3000,
      status: 'refunded',
      paidAt: new Date('2099-03-01T00:00:00.000Z'),
    }),
    order({
      email: 'ada@example.com',
      totalCents: 0,
      kinds: ['comp'],
      name: 'Ada Lovelace',
      paidAt: new Date('2099-01-15T00:00:00.000Z'),
    }),
    order({
      email: 'door@example.com',
      totalCents: 4000,
      kinds: ['door'],
      buyerFirstName: 'Door',
      buyerLastName: 'Staff',
    }),
    order({
      email: 'blank@example.com',
      totalCents: 1000,
      name: '   ',
      buyerFirstName: null,
      buyerLastName: null,
    }),
    order({
      email: 'prince@example.com',
      totalCents: 1000,
      name: 'Prince',
    }),
  ])
  const byEmail = new Map(rows.map((row) => [row.email, row]))
  const ada = byEmail.get('ada@example.com')
  assert.ok(ada)
  assert.equal(ada.orderCount, 3)
  assert.equal(ada.totalSpendCents, 2606 + 4000)
  assert.equal(ada.firstName, 'Ada')
  assert.equal(ada.lastName, 'Lovelace')
  assert.equal(ada.phone, '555-0100')
  assert.equal(ada.gender, 'FEMALE')
  assert.equal(ada.lastOrderAt.toISOString(), '2099-02-01T00:00:00.000Z')
  assert.equal(byEmail.get('door@example.com')?.totalSpendCents, 0)
  assert.equal(byEmail.get('door@example.com')?.orderCount, 1)
  assert.equal(byEmail.get('blank@example.com')?.firstName, '')
  assert.equal(byEmail.get('blank@example.com')?.lastName, '')
  assert.equal(byEmail.get('prince@example.com')?.firstName, 'Prince')
  assert.equal(byEmail.get('prince@example.com')?.lastName, '')

  const found = filterCustomers(rows, '5550100')
  assert.deepEqual(found.map((row) => row.email), ['ada@example.com'])
  const sorted = sortCustomers(rows, 'spend_desc')
  assert.equal(sorted[0].email, 'ada@example.com')
})

test('the customer CSV escapes commas, quotes, and spreadsheet formulas', () => {
  const csv = customersToCsv([{
    email: 'ada@example.com',
    firstName: 'Ada, "Lovelace"',
    lastName: '=Hopper',
    phone: '+15551212',
    gender: null,
    totalSpendCents: 2606,
    orderCount: 2,
    lastOrderAt: new Date('2099-01-02T03:04:05.000Z'),
  }, {
    email: 'minus@example.com',
    firstName: '-Ann',
    lastName: '@Ng',
    phone: '555',
    gender: 'NON_BINARY',
    totalSpendCents: 0,
    orderCount: 1,
    lastOrderAt: new Date('2099-01-03T00:00:00.000Z'),
  }])
  assert.match(csv, /"Ada, ""Lovelace"""/)
  assert.match(csv, /"'=Hopper"/)
  assert.match(csv, /"'\+15551212"/)
  assert.match(csv, /"'-Ann"/)
  assert.match(csv, /"'@Ng"/)
  assert.match(csv, /Non-binary/)
  assert.equal(csv.split('\n')[0], 'First name,Last name,Phone,Email,Gender,Total spend,Orders,Last order')
})

test('a missing checkout name is split from the Stripe customer name', () => {
  const named = buyerForOrder({
    email: 'Ada@Example.com',
    holdName: 'Hold Name',
    holdPhone: null,
    metadata: {
      buyer_first_name: 'Ada',
      buyer_last_name: 'Lovelace',
      buyer_phone: '555-0100',
      buyer_gender: 'FEMALE',
    },
    stripeName: 'Someone Else',
  })
  assert.equal(named.buyerFirstName, 'Ada')
  assert.equal(named.buyerLastName, 'Lovelace')
  assert.equal(named.email, 'ada@example.com')

  const fallback = buyerForOrder({
    email: 'grace@example.com',
    holdName: '',
    holdPhone: '111',
    metadata: {},
    stripeName: 'Grace Hopper',
  })
  assert.equal(fallback.buyerFirstName, 'Grace')
  assert.equal(fallback.buyerLastName, 'Hopper')
  assert.equal(fallback.phone, '111')
})

serial('the webhook stores buyer fields once and does not overwrite them', async () => {
  await resetDb()
  const { tier } = await createTier()
  const payments = fakePayments()
  const mail = capturingSender()
  const result = await buyer(1, tier.id, payments.payments)
  assert.equal(result.ok, true)
  const hold = await getPrisma().inventoryHold.findFirstOrThrow({ where: { ticketTypeId: tier.id } })
  const session = {
    ...paidSession(hold),
    customerName: 'Someone Else',
    metadata: {
      hold_id: hold.id,
      buyer_first_name: 'Ada',
      buyer_last_name: 'Lovelace',
      buyer_phone: '555-0199',
      buyer_gender: 'FEMALE',
    },
  }
  await processTicketWebhook({
    id: 'evt_buyer_fields',
    type: 'checkout.session.completed',
    session,
  }, { payments: payments.payments, sender: mail.sender })
  const stored = await getPrisma().order.findFirstOrThrow()
  assert.equal(stored.buyerFirstName, 'Ada')
  assert.equal(stored.buyerLastName, 'Lovelace')
  assert.equal(stored.buyerPhone, '555-0199')
  assert.equal(stored.buyerGender, 'FEMALE')

  await processTicketWebhook({
    id: 'evt_buyer_fields_again',
    type: 'checkout.session.completed',
    session: {
      ...session,
      metadata: { ...session.metadata, buyer_first_name: 'Changed' },
    },
  }, { payments: payments.payments, sender: mail.sender })
  const again = await getPrisma().order.findFirstOrThrow()
  assert.equal(again.buyerFirstName, 'Ada')
  assert.equal(again.id, stored.id)
})
