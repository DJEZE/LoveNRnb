import './env'
import assert from 'node:assert/strict'
import { buyerFeeQuote } from '../../lib/tickets/buyer-fee'
import { getPrisma } from '../../lib/tickets/db'
import { decideEntry } from '../../lib/tickets/entry'
import { processTicketWebhook } from '../../lib/tickets/webhook'
import { loadSigningKeys, signTicketToken } from '../../lib/tickets/qr'
import { buyer, capturingSender, createTier, fakePayments, paidSession, resetDb, serial } from './helpers'

serial('a bundle fee counts every ticket, and the purchase has to fit', async () => {
  assert.equal(buyerFeeQuote(10000, 4).totalCents, 11154)
  assert.equal(buyerFeeQuote(10000, 4).feeCents, 1154)

  await resetDb()
  const { tier } = await createTier({ cap: 6, admits: 4, priceCents: 10000, maxPerOrder: 2 })
  await getPrisma().ticketType.update({ where: { id: tier.id }, data: { bundleSize: 4, admits: 4 } })
  const payments = fakePayments()
  const tooBig = await buyer(1, tier.id, payments.payments, 2)
  assert.equal(tooBig.ok, false)
  const fit = await buyer(2, tier.id, payments.payments, 1)
  assert.equal(fit.ok, true)
  const hold = await getPrisma().inventoryHold.findFirstOrThrow({ where: { status: 'active' } })
  assert.equal(hold.admissions, 4)
})

serial('a paid bundle issues one QR per ticket, once, and each scans on its own', async () => {
  await resetDb()
  const { tier, event } = await createTier({ cap: 8, admits: 4, priceCents: 10000, maxPerOrder: 1 })
  await getPrisma().ticketType.update({ where: { id: tier.id }, data: { bundleSize: 4, admits: 4 } })
  const payments = fakePayments()
  const mail = capturingSender()
  assert.equal((await buyer(1, tier.id, payments.payments, 1)).ok, true)
  const hold = await getPrisma().inventoryHold.findFirstOrThrow()
  const session = paidSession(hold)
  const webhook = {
    id: 'evt_bundle_once',
    type: 'checkout.session.completed' as const,
    session,
  }
  await processTicketWebhook(webhook, { payments: payments.payments, sender: mail.sender })
  await processTicketWebhook(webhook, { payments: payments.payments, sender: mail.sender })
  const tickets = await getPrisma().ticket.findMany({ orderBy: { id: 'asc' } })
  assert.equal(tickets.length, 4)
  assert.equal(await getPrisma().order.count(), 1)
  assert.equal(event.id, tickets[0].eventId)

  const keys = loadSigningKeys()
  for (const ticket of tickets) {
    const token = signTicketToken({ tid: ticket.id, eid: ticket.eventId, v: ticket.tokenVersion, kid: keys.kid }, keys)
    const first = await decideEntry(token)
    assert.equal(first.ok, true)
    await getPrisma().ticket.update({ where: { id: ticket.id }, data: { status: 'checked_in', checkedInAt: new Date() } })
    const again = await decideEntry(token)
    assert.equal(again.ok, false)
    if (!again.ok) assert.equal(again.reason, 'checked_in')
  }
})
