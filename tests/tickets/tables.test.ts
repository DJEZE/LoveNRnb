import './env'
import assert from 'node:assert/strict'
import test from 'node:test'
import { readFileSync } from 'node:fs'
import { NextRequest } from 'next/server'
import { POST as postQuote } from '../../app/api/tickets/quote/route'
import { buyerFeeQuote } from '../../lib/tickets/buyer-fee'
import { feeUnitsPerPurchase, TABLE_GUESTS, ticketsIssuedPerPurchase } from '../../lib/tickets/bundle'
import { createMultiTicketCheckout } from '../../lib/tickets/checkout-multi'
import { getPublicEventBySlug } from '../../lib/tickets/catalog'
import { getPrisma } from '../../lib/tickets/db'
import { createEmbeddedPayment } from '../../lib/tickets/embedded-payment'
import { publicFromCents, tierFeeLabel } from '../../lib/tickets/offer'
import { processTicketWebhook } from '../../lib/tickets/webhook'
import { capturingSender, fakePayments, resetDb, serial } from './helpers'

const ONE_TABLE_FEE = 1715
const ONE_TABLE_TOTAL = 16715
const TWO_TABLE_FEE = 3399
const TWO_TABLE_TOTAL = 33399

test('one $150 VIP table is $167.15, and two tables count 12 guests', () => {
  assert.equal(TABLE_GUESTS, 6)
  const one = buyerFeeQuote(15000, TABLE_GUESTS)
  assert.equal(one.feeCents, ONE_TABLE_FEE)
  assert.equal(one.totalCents, ONE_TABLE_TOTAL)
  const two = buyerFeeQuote(30000, TABLE_GUESTS * 2)
  assert.equal(two.feeCents, TWO_TABLE_FEE)
  assert.equal(two.totalCents, TWO_TABLE_TOTAL)

  const table = { priceCents: 15000, currency: 'usd', isTable: true, admits: 6, bundleSize: 6 }
  assert.equal(ticketsIssuedPerPurchase(table), 1)
  assert.equal(feeUnitsPerPurchase(table), 6)
  assert.equal(tierFeeLabel(table), '$167.15 incl. $17.15 fees')
  assert.equal(publicFromCents([{
    ...table,
    onSale: true,
    selectable: 4,
    visibility: 'public',
    kind: 'vip',
  }]), ONE_TABLE_TOTAL)
})

async function applyTableMigration() {
  const raw = readFileSync('prisma/migrations/manual_vip_table.sql', 'utf8')
  const statements = raw
    .split('\n')
    .filter((line) => !line.trim().startsWith('--'))
    .join('\n')
    .split(';')
    .map((statement) => statement.trim())
    .filter(Boolean)
  for (const statement of statements) {
    await getPrisma().$executeRawUnsafe(statement)
  }
}

async function valentineTier(name: string, slug: string, groupName: string) {
  const prisma = getPrisma()
  const venue = await prisma.venue.create({
    data: {
      name: 'The Example Hall',
      address: '100 Sample Street',
      city: 'Houston',
      state: 'TX',
      postalCode: '00000',
      timezone: 'America/Chicago',
    },
  })
  const event = await prisma.event.create({
    data: {
      slug,
      name: 'SAMPLE EVENT - not real',
      status: 'published',
      salesMode: 'onsale',
      venueId: venue.id,
      startsAt: new Date('2099-02-14T02:00:00.000Z'),
      endsAt: new Date('2099-02-14T06:00:00.000Z'),
      doorsAt: new Date('2099-02-14T02:00:00.000Z'),
      agePolicy: '18+ event. Sample only.',
      description: 'Sample Artist and Sample DJ.',
      confirmation: 'founder_confirmed',
      feeMode: 'all_in',
      isSample: true,
      publishedAt: new Date(),
    },
  })
  const group = await prisma.ticketGroup.create({
    data: { eventId: event.id, name: groupName, sortOrder: 0 },
  })
  const tier = await prisma.ticketType.create({
    data: {
      eventId: event.id,
      groupId: group.id,
      name,
      kind: 'vip',
      priceCents: 15000,
      inventoryCap: 10,
      admits: 6,
      bundleSize: 6,
      isTable: false,
      maxPerOrder: 4,
      minPerOrder: 1,
    },
  })
  return { event, group, tier }
}

serial('the backfill marks VIP Tables, and checkout issues one QR per table', async () => {
  await applyTableMigration()
  await resetDb()
  const { event, tier } = await valentineTier('VIP Tables', 'lovenrnb-the-valentine-s-experience', 'VIP TABLES')
  const decoy = await valentineTier('VIP Tables', 'other-night', 'VIP TABLES')
  const otherName = await valentineTier('VIP', 'lovenrnb-the-valentine-s-experience-late', 'VIP TABLES')
  await applyTableMigration()

  const prisma = getPrisma()
  assert.equal((await prisma.ticketType.findUniqueOrThrow({ where: { id: tier.id } })).isTable, true)
  assert.equal((await prisma.ticketType.findUniqueOrThrow({ where: { id: decoy.tier.id } })).isTable, false)
  assert.equal((await prisma.ticketType.findUniqueOrThrow({ where: { id: otherName.tier.id } })).isTable, false)

  const page = await getPublicEventBySlug(event.slug)
  const listed = page?.tiers.find((row) => row.id === tier.id)
  assert.equal(listed?.isTable, true)
  assert.equal(listed?.admits, 1)
  assert.equal(page?.groups[0]?.name, 'VIP TABLES')
  assert.equal(publicFromCents(page?.groups[0]?.tiers ?? []), ONE_TABLE_TOTAL)

  const oneQuote = await postQuote(new NextRequest('http://localhost/api/tickets/quote', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ items: [{ ticketTypeId: tier.id, quantity: 1 }] }),
  }))
  assert.equal(oneQuote.status, 200)
  assert.deepEqual(await oneQuote.json(), {
    subtotalCents: 15000,
    ticketCount: 6,
    feeCents: ONE_TABLE_FEE,
    totalCents: ONE_TABLE_TOTAL,
    currency: 'usd',
  })

  const twoQuote = await postQuote(new NextRequest('http://localhost/api/tickets/quote', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ items: [{ ticketTypeId: tier.id, quantity: 2 }] }),
  }))
  assert.equal(twoQuote.status, 200)
  assert.deepEqual(await twoQuote.json(), {
    subtotalCents: 30000,
    ticketCount: 12,
    feeCents: TWO_TABLE_FEE,
    totalCents: TWO_TABLE_TOTAL,
    currency: 'usd',
  })

  const payments = fakePayments()
  const seenFees: number[] = []
  const hosted = await createMultiTicketCheckout({
    items: [{ ticketTypeId: tier.id, quantity: 1 }],
    name: 'Table Buyer',
    email: 'table-one@example.com',
    idempotencyKey: 'vip-table-one-hosted',
    rateSubject: 'vip-table-hosted-ip',
  }, {
    payments: {
      ...payments.payments,
      async createMultiCheckoutSession(input) {
        seenFees.push(input.feeCents)
        return payments.payments.createMultiCheckoutSession(input)
      },
    },
  })
  assert.equal(hosted.ok, true)
  assert.deepEqual(seenFees, [ONE_TABLE_FEE])
  const hostedHold = await prisma.inventoryHold.findFirstOrThrow({ where: { buyerEmail: 'table-one@example.com' } })
  assert.equal(hostedHold.quantity, 1)
  assert.equal(hostedHold.admits, 1)
  assert.equal(hostedHold.admissions, 1)
  const mail = capturingSender()
  await processTicketWebhook({
    id: 'evt_vip_table_one',
    type: 'checkout.session.completed',
    session: {
      id: hostedHold.stripeCheckoutSessionId ?? '',
      payment_status: 'paid',
      amount_total: ONE_TABLE_TOTAL,
      currency: 'usd',
      payment_intent: 'pi_vip_table_one',
      metadata: { hold_ids: hostedHold.id, buyer_first_name: 'Table', buyer_last_name: 'Buyer' },
    },
  }, { payments: payments.payments, sender: mail.sender })
  const oneOrder = await prisma.order.findFirstOrThrow({ where: { email: 'table-one@example.com' }, include: { tickets: true } })
  assert.equal(oneOrder.faceCents, 15000)
  assert.equal(oneOrder.buyerFeeCents, ONE_TABLE_FEE)
  assert.equal(oneOrder.totalCents, ONE_TABLE_TOTAL)
  assert.equal(oneOrder.tickets.length, 1)

  const embedded = await createEmbeddedPayment({
    items: [{ ticketTypeId: tier.id, quantity: 2 }],
    firstName: 'Table',
    lastName: 'Pair',
    email: 'table-two@example.com',
    phone: '555-0100',
    gender: 'FEMALE',
    idempotencyKey: 'vip-table-two-embedded',
    rateSubject: 'vip-table-embedded-ip',
  }, { payments: payments.payments })
  assert.equal(embedded.ok, true)
  if (!embedded.ok) return
  assert.equal(embedded.amountCents, TWO_TABLE_TOTAL)
  assert.equal(payments.createdIntents.at(-1)?.amountCents, TWO_TABLE_TOTAL)
  assert.equal(payments.createdIntents.at(-1)?.metadata.fee_cents, String(TWO_TABLE_FEE))
  const pairHolds = await prisma.inventoryHold.findMany({ where: { buyerEmail: 'table-two@example.com' } })
  assert.equal(pairHolds.length, 1)
  assert.equal(pairHolds[0]?.admits, 1)
  assert.equal(pairHolds[0]?.admissions, 2)
  await processTicketWebhook({
    id: 'evt_vip_table_two',
    type: 'payment_intent.succeeded',
    paymentIntent: {
      id: embedded.paymentIntentId,
      status: 'succeeded',
      amount: TWO_TABLE_TOTAL,
      currency: 'usd',
      metadata: {
        hold_ids: pairHolds[0]?.id ?? '',
        buyer_first_name: 'Table',
        buyer_last_name: 'Pair',
        buyer_phone: '555-0100',
      },
    },
  }, { payments: payments.payments, sender: mail.sender })
  const twoOrder = await prisma.order.findFirstOrThrow({ where: { email: 'table-two@example.com' }, include: { tickets: true } })
  assert.equal(twoOrder.faceCents, 30000)
  assert.equal(twoOrder.buyerFeeCents, TWO_TABLE_FEE)
  assert.equal(twoOrder.totalCents, TWO_TABLE_TOTAL)
  assert.equal(twoOrder.tickets.length, 2)
  assert.equal((await prisma.ticketType.findUniqueOrThrow({ where: { id: tier.id } })).soldCount, 3)
})
