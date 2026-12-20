import assert from 'node:assert/strict'
import test from 'node:test'
import { buyerForPayment } from '../../lib/tickets/buyer'
import { buyerFeeQuote } from '../../lib/tickets/buyer-fee'
import { ticketsToBundleQuantity } from '../../lib/tickets/bundle'
import { groupFromLabel, initialCollapsedGroups } from '../../lib/tickets/sheet-groups'
import {
  continueBlockReason,
  quoteMatchesIssuedTickets,
  selectionLines,
  selectionTotals,
  stepBundleTickets,
  ticketButtonLabel,
} from '../../lib/tickets/sheet-quantity'

const limits = { minPurchases: 1, maxPurchases: 4 }

test('a 2-pack stepper counts tickets and steps by the pack', () => {
  assert.equal(stepBundleTickets(0, 2, 'add', limits), 2)
  assert.equal(stepBundleTickets(2, 2, 'add', limits), 4)
  assert.equal(stepBundleTickets(6, 2, 'add', limits), 8)
  assert.equal(stepBundleTickets(8, 2, 'add', limits), 8)
  assert.equal(stepBundleTickets(2, 2, 'remove', limits), 0)
  assert.equal(stepBundleTickets(4, 2, 'remove', limits), 2)
  assert.equal(stepBundleTickets(0, 1, 'add', { minPurchases: 1, maxPurchases: 8 }), 1)
  assert.equal(stepBundleTickets(1, 1, 'add', { minPurchases: 1, maxPurchases: 8 }), 2)
  assert.equal(ticketsToBundleQuantity(2, 2), 1)
  assert.equal(ticketsToBundleQuantity(4, 2), 2)
  assert.equal(ticketsToBundleQuantity(1, 2), null)
})

test('a bundle quote is ready only when the fee counted every issued ticket', () => {
  const lines = selectionLines([{
    id: 'bogo',
    priceCents: 3000,
    bundleSize: 2,
    admits: 2,
    minPerOrder: 1,
    maxPerOrder: 4,
    selectable: 4,
  }], { bogo: 2 })
  assert.equal(lines[0]?.tickets, 2)
  assert.equal(lines[0]?.bundleQuantity, 1)
  assert.equal(lines[0]?.faceCents, 3000)
  const totals = selectionTotals(lines)
  const quote = buyerFeeQuote(3000, 2)
  assert.equal(quote.feeCents, 533)
  assert.equal(quote.totalCents, 3533)
  assert.equal(quoteMatchesIssuedTickets(quote, totals, false), true)
  assert.equal(quote.ticketCount === lines[0]?.bundleQuantity, false)
  assert.equal(quoteMatchesIssuedTickets({ subtotalCents: 3000, ticketCount: 1 }, totals, false), false)
  assert.equal(quoteMatchesIssuedTickets(quote, totals, true), false)
})

test('the ticket button says Select tickets until one is picked', () => {
  assert.equal(ticketButtonLabel(0, null), 'Select tickets')
  assert.equal(ticketButtonLabel(0, '$35.33'), 'Select tickets')
  assert.equal(ticketButtonLabel(2, null), 'Continue')
  assert.equal(ticketButtonLabel(2, '$35.33'), 'Continue · $35.33')
})

test('continue waits for a ticket and the terms', () => {
  assert.equal(continueBlockReason({ tickets: 0, agreed: false }), 'Select a ticket to continue.')
  assert.equal(continueBlockReason({ tickets: 2, agreed: false }), 'Agree to the terms to continue.')
  assert.equal(continueBlockReason({ tickets: 2, agreed: true }), null)
})

test('every ticket group starts collapsed, including general admission', () => {
  const collapsed = initialCollapsedGroups([
    { id: 'ga' },
    { id: 'offers' },
    { id: 'vip' },
  ])
  assert.deepEqual(collapsed, { ga: true, offers: true, vip: true })
  assert.deepEqual(initialCollapsedGroups([]), {})
})

test('a table quote counts six guests while the stepper stays one ticket', () => {
  const table = {
    id: 'table',
    priceCents: 15000,
    bundleSize: 1,
    admits: 1,
    isTable: true,
    minPerOrder: 1,
    maxPerOrder: 4,
    selectable: 4,
  }
  const one = selectionLines([table], { table: 1 })
  assert.equal(one[0]?.tickets, 1)
  assert.equal(one[0]?.bundleQuantity, 1)
  assert.equal(one[0]?.feeUnits, 6)
  const oneTotals = selectionTotals(one)
  assert.equal(quoteMatchesIssuedTickets(buyerFeeQuote(15000, 6), oneTotals, false), true)
  assert.equal(oneTotals.issuedTickets, 1)
  assert.equal(quoteMatchesIssuedTickets({ subtotalCents: 15000, ticketCount: 1 }, oneTotals, false), false)

  const two = selectionLines([table], { table: 2 })
  assert.equal(two[0]?.tickets, 2)
  assert.equal(two[0]?.bundleQuantity, 2)
  assert.equal(two[0]?.feeUnits, 12)
  assert.equal(quoteMatchesIssuedTickets(buyerFeeQuote(30000, 12), selectionTotals(two), false), true)
})

test('a closed group header uses the cheapest per-person all-in', () => {
  const onSale = { visibility: 'public' as const, onSale: true, selectable: 4, currency: 'usd' }
  const general = { ...onSale, priceCents: 2000, admits: 1, bundleSize: 1, kind: 'ga' }
  const bogo = { ...onSale, priceCents: 3000, admits: 2, bundleSize: 2, kind: 'group_bundle' }
  const couples = { ...onSale, priceCents: 3500, admits: 2, bundleSize: 2, kind: 'group_bundle' }
  const soldOut = { ...bogo, onSale: false, selectable: 0 }
  assert.equal(groupFromLabel([general]), 'from $22.97')
  assert.equal(groupFromLabel([bogo, couples]), 'from $17.67')
  assert.equal(groupFromLabel([soldOut]), null)
  const table = { ...onSale, priceCents: 15000, admits: 1, bundleSize: 1, isTable: true, kind: 'vip' }
  assert.equal(groupFromLabel([table]), 'from $167.15')
})

test('typed checkout fields win over the wallet sheet', () => {
  const filled = buyerForPayment(
    { firstName: 'Ada', lastName: 'Lovelace', email: 'ada@example.com', phone: '555-0100', gender: 'FEMALE' },
    { name: 'Wallet Person', email: 'wallet@example.com', phone: '555-0199' },
  )
  assert.equal(filled.ok, true)
  if (!filled.ok) return
  assert.equal(filled.buyer.firstName, 'Ada')
  assert.equal(filled.buyer.lastName, 'Lovelace')
  assert.equal(filled.buyer.email, 'ada@example.com')
  assert.equal(filled.buyer.phone, '555-0100')
  assert.equal(filled.buyer.gender, 'FEMALE')

  const wallet = buyerForPayment(
    { firstName: '', lastName: '', email: '', phone: '', gender: 'FEMALE' },
    { name: 'Grace Hopper', email: 'grace@example.com', phone: '555-0142' },
  )
  assert.equal(wallet.ok, true)
  if (!wallet.ok) return
  assert.equal(wallet.buyer.firstName, 'Grace')
  assert.equal(wallet.buyer.lastName, 'Hopper')
  assert.equal(wallet.buyer.email, 'grace@example.com')
  assert.equal(wallet.buyer.phone, '555-0142')
  assert.equal(wallet.buyer.gender, 'FEMALE')

  const missingGender = buyerForPayment(
    { firstName: '', lastName: '', email: '', phone: '', gender: null },
    { name: 'Grace Hopper', email: 'grace@example.com', phone: '555-0142' },
  )
  assert.equal(missingGender.ok, false)
})

test('a selection of only $0 tickets is a free order that needs no card and no promo', async () => {
  const { selectionIsFree } = await import('../../lib/tickets/sheet-quantity')
  assert.equal(selectionIsFree({ faceCents: 0, issuedTickets: 2 }), true)
  assert.equal(selectionIsFree({ faceCents: 0, issuedTickets: 0 }), false)
  assert.equal(selectionIsFree({ faceCents: 2000, issuedTickets: 1 }), false)
})
