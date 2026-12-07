import './env'
import assert from 'node:assert/strict'
import { NextRequest } from 'next/server'
import { CHECKOUT_RATE_LIMIT, ConfigError } from '../../lib/tickets/config'
import { getPrisma } from '../../lib/tickets/db'
import { getTicketStripe } from '../../lib/tickets/payments'
import { POST as postStripeTicketsWebhook } from '../../app/api/webhooks/stripe-tickets/route'
import { decideEntry } from '../../lib/tickets/entry'
import { expireCheckoutSession, fulfillPaidSession } from '../../lib/tickets/fulfill'
import { getPublicEventBySlug, listPublicEvents } from '../../lib/tickets/catalog'
import { consumeRateLimit } from '../../lib/tickets/rate-limit'
import { loadSigningKeys, signTicketToken } from '../../lib/tickets/qr'
import { deliverTicketEmail, resendTicketEmail, retryDueTicketEmails } from '../../lib/tickets/email'
import { processTicketWebhook } from '../../lib/tickets/webhook'
import { buyerFeeQuote } from '../../lib/tickets/buyer-fee'
import { buyer, capturingSender, createTier, fakePayments, paidSession, resetDb, serial } from './helpers'

serial('concurrent checkouts cannot take the last seats twice', async () => {
  await resetDb()
  const { tier } = await createTier({ cap: 2, maxPerOrder: 2 })
  const payments = fakePayments()
  const results = await Promise.all(
    Array.from({ length: 12 }, (_, index) => buyer(index, tier.id, payments.payments)),
  )
  const won = results.filter((result) => result.ok)
  const lost = results.filter((result) => !result.ok)
  assert.equal(won.length, 2)
  assert.equal(lost.length, 10)
  const holds = await getPrisma().inventoryHold.findMany({ where: { ticketTypeId: tier.id, status: 'active' } })
  assert.equal(holds.reduce((sum, hold) => sum + hold.admissions, 0), 2)
  const fresh = await getPrisma().ticketType.findUniqueOrThrow({ where: { id: tier.id } })
  assert.equal(fresh.soldCount, 0)

  const mail = capturingSender()
  for (const hold of holds) {
    const session = paidSession(hold)
    await processTicketWebhook({
      id: `evt_pay_${hold.id}`,
      type: 'checkout.session.completed',
      session,
    }, { payments: payments.payments, sender: mail.sender })
    await processTicketWebhook({
      id: `evt_pay_${hold.id}`,
      type: 'checkout.session.completed',
      session,
    }, { payments: payments.payments, sender: mail.sender })
    await processTicketWebhook({
      id: `evt_async_${hold.id}`,
      type: 'checkout.session.async_payment_succeeded',
      session,
    }, { payments: payments.payments, sender: mail.sender })
  }
  const orders = await getPrisma().order.findMany({ include: { tickets: true } })
  assert.equal(orders.length, 2)
  assert.equal(orders.reduce((sum, order) => sum + order.tickets.length, 0), 2)
  const sold = await getPrisma().ticketType.findUniqueOrThrow({ where: { id: tier.id } })
  assert.equal(sold.soldCount, 2)
  assert.equal(mail.sent.length, 2)
})

serial('a hold past its clock stays reserved until Stripe expires it, then grace', async () => {
  await resetDb()
  const { tier } = await createTier({ cap: 1 })
  const payments = fakePayments()
  const first = await buyer(1, tier.id, payments.payments)
  assert.equal(first.ok, true)
  const hold = await getPrisma().inventoryHold.findFirstOrThrow({ where: { ticketTypeId: tier.id } })
  await getPrisma().inventoryHold.update({
    where: { id: hold.id },
    data: { expiresAt: new Date(Date.now() - 60_000) },
  })
  const blocked = await buyer(2, tier.id, payments.payments)
  assert.equal(blocked.ok, false)
  if (!blocked.ok) assert.equal(blocked.status, 409)
  const stillActive = await getPrisma().inventoryHold.findUniqueOrThrow({ where: { id: hold.id } })
  assert.equal(stillActive.status, 'active')

  await expireCheckoutSession(paidSession(stillActive))
  const duringGrace = await getPrisma().inventoryHold.findUniqueOrThrow({ where: { id: hold.id } })
  assert.equal(duringGrace.status, 'active')
  assert.ok(duringGrace.expiryReceivedAt)
  const stillBlocked = await buyer(3, tier.id, payments.payments)
  assert.equal(stillBlocked.ok, false)

  await getPrisma().inventoryHold.update({
    where: { id: hold.id },
    data: { graceUntil: new Date(Date.now() - 1000) },
  })
  await expireCheckoutSession(paidSession(stillActive))
  const released = await getPrisma().inventoryHold.findUniqueOrThrow({ where: { id: hold.id } })
  assert.equal(released.status, 'expired')
  const next = await buyer(4, tier.id, payments.payments)
  assert.equal(next.ok, true)
})

serial('a bundle consumes admissions, not orders', async () => {
  await resetDb()
  const { tier } = await createTier({ cap: 4, admits: 4, priceCents: 8000, maxPerOrder: 1 })
  const payments = fakePayments()
  const bundle = await buyer(1, tier.id, payments.payments, 1)
  const singleAttempt = await buyer(2, tier.id, payments.payments, 1)
  assert.equal(bundle.ok, true)
  assert.equal(singleAttempt.ok, false)
  const hold = await getPrisma().inventoryHold.findFirstOrThrow()
  assert.equal(hold.admissions, 4)
})

serial('replaying a paid webhook keeps a single order, and a bad amount is counted', async () => {
  await resetDb()
  const { tier } = await createTier({ cap: 5 })
  const payments = fakePayments()
  const mail = capturingSender()
  assert.equal((await buyer(1, tier.id, payments.payments)).ok, true)
  const hold = await getPrisma().inventoryHold.findFirstOrThrow()
  const session = paidSession(hold)
  const event = {
    id: 'evt_once',
    type: 'checkout.session.completed' as const,
    session,
  }
  await processTicketWebhook(event, { payments: payments.payments, sender: mail.sender })
  await processTicketWebhook(event, { payments: payments.payments, sender: mail.sender })
  assert.equal(await getPrisma().order.count(), 1)
  assert.equal(await getPrisma().ticket.count(), 1)

  const unpaid = { ...session, payment_status: 'unpaid' }
  await processTicketWebhook({
    id: 'evt_unpaid',
    type: 'checkout.session.completed',
    session: unpaid,
  }, { payments: payments.payments, sender: mail.sender })
  assert.equal(await getPrisma().order.count(), 1)

  await resetDb()
  const again = await createTier({ cap: 5 })
  assert.equal((await buyer(9, again.tier.id, payments.payments)).ok, true)
  const second = await getPrisma().inventoryHold.findFirstOrThrow()
  const bad = paidSession(second, 1)
  await assert.rejects(() => processTicketWebhook({
    id: 'evt_bad_amount',
    type: 'checkout.session.completed',
    session: bad,
  }, { payments: payments.payments, sender: mail.sender }))
  const counter = await getPrisma().opsCounter.findUnique({ where: { key: 'stripe_tickets_webhook_failures' } })
  assert.equal(counter?.count, 1)
  assert.equal(await getPrisma().order.count(), 0)
  await processTicketWebhook({
    id: 'evt_bad_amount',
    type: 'checkout.session.completed',
    session: paidSession(second),
  }, { payments: payments.payments, sender: mail.sender })
  assert.equal(await getPrisma().order.count(), 1)
  const counterAfter = await getPrisma().opsCounter.findUnique({ where: { key: 'stripe_tickets_webhook_failures' } })
  assert.equal(counterAfter?.count, 1)
})

serial('payment during grace issues the ticket; a sold-out payment is refunded once', async () => {
  await resetDb()
  const { tier } = await createTier({ cap: 1 })
  const payments = fakePayments()
  const mail = capturingSender()
  assert.equal((await buyer(1, tier.id, payments.payments)).ok, true)
  const hold = await getPrisma().inventoryHold.findFirstOrThrow()
  await expireCheckoutSession(paidSession(hold))
  await fulfillPaidSession(paidSession(hold), { payments: payments.payments, sender: mail.sender })
  const issued = await getPrisma().inventoryHold.findUniqueOrThrow({ where: { id: hold.id } })
  assert.equal(issued.status, 'converted')
  assert.equal(await getPrisma().ticket.count(), 1)
  assert.equal(payments.refunds.length, 0)

  await resetDb()
  const soldOut = await createTier({ cap: 1 })
  const late = fakePayments()
  const apology = capturingSender()
  assert.equal((await buyer(1, soldOut.tier.id, late.payments)).ok, true)
  const first = await getPrisma().inventoryHold.findFirstOrThrow()
  await getPrisma().inventoryHold.update({
    where: { id: first.id },
    data: { graceUntil: new Date(Date.now() - 1000), expiresAt: new Date(Date.now() - 60_000) },
  })
  await expireCheckoutSession(paidSession(first))
  assert.equal((await getPrisma().inventoryHold.findUniqueOrThrow({ where: { id: first.id } })).status, 'expired')
  assert.equal((await buyer(2, soldOut.tier.id, late.payments)).ok, true)
  const second = await getPrisma().inventoryHold.findFirstOrThrow({ where: { status: 'active' } })
  await processTicketWebhook({
    id: 'evt_second',
    type: 'checkout.session.completed',
    session: paidSession(second),
  }, { payments: late.payments, sender: apology.sender })
  await processTicketWebhook({
    id: 'evt_late',
    type: 'checkout.session.completed',
    session: paidSession(first),
  }, { payments: late.payments, sender: apology.sender })
  await processTicketWebhook({
    id: 'evt_late',
    type: 'checkout.session.completed',
    session: paidSession(first),
  }, { payments: late.payments, sender: apology.sender })

  const tickets = await getPrisma().ticket.findMany()
  assert.equal(tickets.length, 1)
  assert.equal(tickets[0].ownerEmail, 'buyer2@example.com')
  const refunded = await getPrisma().order.findFirstOrThrow({ where: { email: 'buyer1@example.com' } })
  assert.equal(refunded.status, 'refunded')
  assert.equal(refunded.failureReason, 'sold_out_at_payment')
  assert.equal(late.refunds.length, 1)
  assert.equal(apology.sent.filter((message) => message.subject.startsWith('Refund')).length, 1)
  assert.equal(await getPrisma().ticketType.findUniqueOrThrow({ where: { id: soldOut.tier.id } }).then((row) => row.soldCount), 1)
})

serial('full and partial refunds and disputes void tickets once', async () => {
  await resetDb()
  const { tier } = await createTier({ cap: 4, maxPerOrder: 4 })
  const payments = fakePayments()
  const mail = capturingSender()
  assert.equal((await buyer(1, tier.id, payments.payments, 2)).ok, true)
  const hold = await getPrisma().inventoryHold.findFirstOrThrow()
  await processTicketWebhook({
    id: 'evt_two',
    type: 'checkout.session.completed',
    session: paidSession(hold),
  }, { payments: payments.payments, sender: mail.sender })
  const order = await getPrisma().order.findFirstOrThrow({ include: { tickets: true } })
  assert.equal(order.tickets.length, 2)

  const partial = {
    id: 'ch_partial',
    amount: order.totalCents,
    amount_refunded: 2500,
    payment_intent: order.stripePaymentIntentId,
    refunds: [{ id: 're_partial', amount: 2500, status: 'succeeded' }],
  }
  await processTicketWebhook({ id: 'evt_partial', type: 'charge.refunded', charge: partial }, { payments: payments.payments, sender: mail.sender })
  await processTicketWebhook({ id: 'evt_partial', type: 'charge.refunded', charge: partial }, { payments: payments.payments, sender: mail.sender })
  await processTicketWebhook({ id: 'evt_partial_again', type: 'charge.refunded', charge: partial }, { payments: payments.payments, sender: mail.sender })
  const afterPartial = await getPrisma().ticket.findMany({ orderBy: { id: 'asc' } })
  assert.equal(afterPartial.filter((ticket) => ticket.status === 'refunded').length, 1)
  assert.equal(afterPartial.filter((ticket) => ticket.status === 'issued').length, 1)
  assert.equal(await getPrisma().refund.count(), 1)
  assert.equal((await getPrisma().ticketType.findUniqueOrThrow({ where: { id: tier.id } })).soldCount, 1)

  const refundedTicket = afterPartial.find((ticket) => ticket.status === 'refunded')!
  const keys = loadSigningKeys()
  const refundedToken = signTicketToken({
    tid: refundedTicket.id,
    eid: refundedTicket.eventId,
    v: refundedTicket.tokenVersion,
    kid: keys.kid,
  }, keys)
  const decision = await decideEntry(refundedToken)
  assert.equal(decision.ok, false)
  if (!decision.ok) assert.equal(decision.reason, 'refunded')

  const full = {
    ...partial,
    amount_refunded: order.totalCents,
    refunds: [
      { id: 're_partial', amount: 2500, status: 'succeeded' },
      { id: 're_rest', amount: order.totalCents - 2500, status: 'succeeded' },
    ],
  }
  await processTicketWebhook({ id: 'evt_full', type: 'charge.refunded', charge: full }, { payments: payments.payments, sender: mail.sender })
  assert.equal(await getPrisma().ticket.count({ where: { status: 'refunded' } }), 2)
  assert.equal(await getPrisma().refund.count(), 2)
  assert.equal((await getPrisma().order.findUniqueOrThrow({ where: { id: order.id } })).status, 'refunded')
  assert.equal((await getPrisma().ticketType.findUniqueOrThrow({ where: { id: tier.id } })).soldCount, 0)

  await resetDb()
  const disputedTier = await createTier({ cap: 2 })
  assert.equal((await buyer(3, disputedTier.tier.id, payments.payments)).ok, true)
  const disputeHold = await getPrisma().inventoryHold.findFirstOrThrow()
  await processTicketWebhook({
    id: 'evt_dispute_order',
    type: 'checkout.session.completed',
    session: paidSession(disputeHold),
  }, { payments: payments.payments, sender: mail.sender })
  const disputedOrder = await getPrisma().order.findFirstOrThrow()
  const dispute = {
    id: 'dp_1',
    amount: disputedOrder.totalCents,
    reason: 'fraudulent',
    status: 'needs_response',
    payment_intent: disputedOrder.stripePaymentIntentId,
    chargeId: 'ch_dispute',
    evidenceDueBy: null,
  }
  await processTicketWebhook({ id: 'evt_dp_created', type: 'charge.dispute.created', dispute }, { payments: payments.payments, sender: mail.sender })
  await processTicketWebhook({ id: 'evt_dp_created', type: 'charge.dispute.created', dispute }, { payments: payments.payments, sender: mail.sender })
  const voided = await getPrisma().ticket.findFirstOrThrow()
  assert.equal(voided.status, 'void')
  assert.equal(await getPrisma().dispute.count(), 1)
  assert.equal((await getPrisma().ticketType.findUniqueOrThrow({ where: { id: disputedTier.tier.id } })).soldCount, 1)
  const voidToken = signTicketToken({ tid: voided.id, eid: voided.eventId, v: voided.tokenVersion, kid: keys.kid }, keys)
  const voidDecision = await decideEntry(voidToken)
  assert.equal(voidDecision.ok, false)
  if (!voidDecision.ok) assert.equal(voidDecision.reason, 'void')

  await processTicketWebhook({
    id: 'evt_dp_updated',
    type: 'charge.dispute.updated',
    dispute: { ...dispute, status: 'under_review' },
  }, { payments: payments.payments, sender: mail.sender })
  assert.equal((await getPrisma().dispute.findFirstOrThrow()).status, 'under_review')

  await processTicketWebhook({
    id: 'evt_dp_won',
    type: 'charge.dispute.closed',
    dispute: { ...dispute, status: 'won' },
  }, { payments: payments.payments, sender: mail.sender })
  assert.equal((await getPrisma().ticket.findFirstOrThrow()).status, 'issued')
  assert.equal((await getPrisma().ticketType.findUniqueOrThrow({ where: { id: disputedTier.tier.id } })).soldCount, 1)

  await resetDb()
  const lostTier = await createTier({ cap: 1 })
  assert.equal((await buyer(4, lostTier.tier.id, payments.payments)).ok, true)
  const lostHold = await getPrisma().inventoryHold.findFirstOrThrow()
  await processTicketWebhook({
    id: 'evt_lost_order',
    type: 'checkout.session.completed',
    session: paidSession(lostHold),
  }, { payments: payments.payments, sender: mail.sender })
  const lostOrder = await getPrisma().order.findFirstOrThrow()
  const lost = {
    id: 'dp_lost',
    amount: lostOrder.totalCents,
    reason: 'product_not_received',
    status: 'lost',
    payment_intent: lostOrder.stripePaymentIntentId,
    chargeId: 'ch_lost',
    evidenceDueBy: null,
  }
  await processTicketWebhook({ id: 'evt_lost', type: 'charge.dispute.closed', dispute: lost }, { payments: payments.payments, sender: mail.sender })
  await processTicketWebhook({ id: 'evt_lost_replay', type: 'charge.dispute.closed', dispute: lost }, { payments: payments.payments, sender: mail.sender })
  assert.equal((await getPrisma().ticket.findFirstOrThrow()).status, 'void')
  assert.equal((await getPrisma().ticketType.findUniqueOrThrow({ where: { id: lostTier.tier.id } })).soldCount, 0)
  assert.equal((await getPrisma().dispute.findFirstOrThrow()).inventoryReturned, true)
})

serial('unconfirmed and draft events stay off the public pages and checkout', async () => {
  await resetDb()
  const hidden = await createTier({ confirmation: 'unconfirmed', slug: 'secret-show' })
  const draft = await createTier({ status: 'draft', confirmation: 'founder_confirmed', slug: 'draft-show' })
  const visible = await createTier({ slug: 'sample-visible' })
  const listed = await listPublicEvents()
  assert.deepEqual(listed.map((event) => event.slug).sort(), ['sample-visible'])
  assert.equal(await getPublicEventBySlug('secret-show'), null)
  assert.equal(await getPublicEventBySlug('draft-show'), null)
  assert.equal((await getPublicEventBySlug('sample-visible'))?.name, 'SAMPLE EVENT - not real')
  const payments = fakePayments()
  const hiddenBuy = await buyer(1, hidden.tier.id, payments.payments)
  const draftBuy = await buyer(2, draft.tier.id, payments.payments)
  assert.equal(hiddenBuy.ok, false)
  assert.equal(draftBuy.ok, false)
  if (!hiddenBuy.ok) assert.equal(hiddenBuy.status, 404)
  if (!draftBuy.ok) assert.equal(draftBuy.status, 404)
  assert.equal(await getPrisma().inventoryHold.count(), 0)
  const missing = await buyer(8, 'missing-tier', payments.payments)
  assert.equal(missing.ok, false)
  if (!missing.ok) assert.equal(missing.status, 404)
  assert.equal((await buyer(3, visible.tier.id, payments.payments)).ok, true)
})

serial('checkout creation is rate limited in Postgres', async () => {
  await resetDb()
  const { tier } = await createTier({ cap: 50, maxPerOrder: 1 })
  const payments = fakePayments()
  const { createTicketCheckout } = await import('../../lib/tickets/checkout')
  let blocked = 0
  for (let index = 0; index < CHECKOUT_RATE_LIMIT + 1; index += 1) {
    const result = await createTicketCheckout({
      ticketTypeId: tier.id,
      quantity: 1,
      name: 'Rate Limited',
      email: `rate${index}@example.com`,
      idempotencyKey: `rate-${index}-abcdefgh`,
      rateSubject: 'same-ip',
    }, { payments: payments.payments })
    if (!result.ok && result.status === 429) blocked += 1
  }
  assert.equal(blocked, 1)
  const direct = await consumeRateLimit({ route: 'POST /api/tickets/checkout', subject: 'same-ip' })
  assert.equal(direct.allowed, false)
})

serial('a failed ticket email retries with backoff and can be resent', async () => {
  await resetDb()
  const { tier } = await createTier({ cap: 2 })
  const payments = fakePayments()
  const mail = capturingSender()
  mail.failNext(1)
  assert.equal((await buyer(1, tier.id, payments.payments)).ok, true)
  const hold = await getPrisma().inventoryHold.findFirstOrThrow()
  await processTicketWebhook({
    id: 'evt_mail',
    type: 'checkout.session.completed',
    session: paidSession(hold),
  }, { payments: payments.payments, sender: mail.sender })
  const email = await getPrisma().ticketEmail.findFirstOrThrow()
  assert.equal(email.attempts, 1)
  assert.equal(email.status, 'pending')
  assert.ok(email.nextAttemptAt.getTime() > Date.now())
  assert.equal(mail.sent.length, 0)
  const skipped = await retryDueTicketEmails(mail.sender)
  assert.equal(skipped.length, 0)
  await getPrisma().ticketEmail.update({
    where: { id: email.id },
    data: { nextAttemptAt: new Date(Date.now() - 1000) },
  })
  const retried = await retryDueTicketEmails(mail.sender)
  assert.equal(retried[0]?.action, 'sent')
  assert.equal(mail.sent.length, 1)
  assert.match(mail.sent[0].subject, /^You're in: SAMPLE EVENT - not real tickets$/)
  assert.doesNotMatch(mail.sent[0].subject, /SAMPLE-/)
  assert.match(mail.sent[0].text, /Order SAMPLE-/)
  assert.match(mail.sent[0].text, /Show this ticket from your Apple Wallet or Google Wallet/)
  assert.match(mail.sent[0].text, /Screenshots aren't accepted/)
  assert.doesNotMatch(mail.sent[0].text, /Screenshots work too/)
  assert.match(mail.sent[0].text, /Service fee \(incl\. sales tax\)/)
  assert.match(mail.sent[0].text, /Total paid/)
  assert.match(mail.sent[0].text, /This is a sample/)
  assert.match(mail.sent[0].html, /apple-touch-icon\.png/)
  assert.match(mail.sent[0].html, /width="280"/)
  assert.match(mail.sent[0].html, /api\/tickets\/qr\//)
  assert.doesNotMatch(`${mail.sent[0].text}\n${mail.sent[0].html}`, /coming soon|demo pass|Transfers are not open/)
  assert.equal(mail.sent[0].attachments.some((file) => file.name.endsWith('.png')), true)
  assert.equal(mail.sent[0].attachments.some((file) => file.name.endsWith('.ics')), true)
  const order = await getPrisma().order.findFirstOrThrow()
  const again = await resendTicketEmail(order.publicNumber, mail.sender)
  assert.equal(again.action, 'sent')
  assert.equal(mail.sent.length, 2)
})

serial('ticket checkout rejects a live Stripe key', async () => {
  await resetDb()
  const { tier } = await createTier({ cap: 1 })
  const previous = rememberTicketEnv()
  process.env.STRIPE_SECRET_KEY = 'sk_live_not_for_tickets'
  delete process.env.TICKETS_ALLOW_LIVE_STRIPE
  try {
    const { createTicketCheckout } = await import('../../lib/tickets/checkout')
    const attempt = (idempotencyKey: string) => createTicketCheckout({
      ticketTypeId: tier.id,
      quantity: 1,
      name: 'Live Key',
      email: 'live@example.com',
      idempotencyKey,
      rateSubject: 'live-key',
    })
    await assert.rejects(() => attempt('live-key-abcdefgh'), (error: unknown) => {
      assert.ok(error instanceof ConfigError)
      assert.match(error.message, /live Stripe key/)
      return true
    })
    process.env.STRIPE_SECRET_KEY = 'rk_live_not_for_tickets'
    await assert.rejects(() => attempt('live-rk-abcdefgh'), /live Stripe key/)
    process.env.STRIPE_SECRET_KEY = 'sk_live_not_for_tickets'
    process.env.TICKETS_ALLOW_LIVE_STRIPE = 'YES'
    await assert.rejects(() => attempt('live-YES-abcdefgh'), /live Stripe key/)
    process.env.TICKETS_ALLOW_LIVE_STRIPE = 'Yes'
    await assert.rejects(() => attempt('live-Yes-abcdefgh'), /live Stripe key/)
    assert.equal(await getPrisma().inventoryHold.count(), 0)
  } finally {
    restoreTicketEnv(previous)
  }
})

serial('live key with switch=yes and a whsec_ secret can create checkout', async () => {
  await resetDb()
  const { tier } = await createTier({ cap: 2, maxPerOrder: 1 })
  const previous = rememberTicketEnv()
  process.env.TICKETS_ALLOW_LIVE_STRIPE = 'yes'
  process.env.STRIPE_TICKETS_WEBHOOK_SECRET = 'whsec_live_tickets'
  process.env.STRIPE_SECRET_KEY = 'sk_live_allowed_for_test'
  try {
    const { createTicketCheckout } = await import('../../lib/tickets/checkout')
    const payments = fakePayments()
    const live = await createTicketCheckout({
      ticketTypeId: tier.id,
      quantity: 1,
      name: 'Live Allowed',
      email: 'live-allowed@example.com',
      idempotencyKey: 'live-yes-abcdefgh',
      rateSubject: 'live-yes',
    }, { payments: payments.payments })
    assert.equal(live.ok, true)
    if (live.ok) assert.match(live.url, /^https:\/\/checkout\.stripe\.test\//)

    process.env.STRIPE_SECRET_KEY = 'rk_live_allowed_for_test'
    const restricted = await createTicketCheckout({
      ticketTypeId: tier.id,
      quantity: 1,
      name: 'Live Restricted',
      email: 'live-restricted@example.com',
      idempotencyKey: 'live-rk-yes-abcdef',
      rateSubject: 'live-rk-yes',
    }, { payments: payments.payments })
    assert.equal(restricted.ok, true)
  } finally {
    restoreTicketEnv(previous)
  }
})

serial('live key with the switch but no webhook secret throws', async () => {
  await resetDb()
  const { tier } = await createTier({ cap: 1 })
  const previous = rememberTicketEnv()
  process.env.TICKETS_ALLOW_LIVE_STRIPE = 'yes'
  process.env.STRIPE_SECRET_KEY = 'sk_live_allowed_for_test'
  delete process.env.STRIPE_TICKETS_WEBHOOK_SECRET
  try {
    const { createTicketCheckout } = await import('../../lib/tickets/checkout')
    const attempt = (idempotencyKey: string) => createTicketCheckout({
      ticketTypeId: tier.id,
      quantity: 1,
      name: 'Live Missing Secret',
      email: 'live-secret@example.com',
      idempotencyKey,
      rateSubject: 'live-secret',
    })
    await assert.rejects(() => attempt('live-nosecret-abcd'), (error: unknown) => {
      assert.ok(error instanceof ConfigError)
      assert.match(error.message, /STRIPE_TICKETS_WEBHOOK_SECRET/)
      assert.match(error.message, /whsec_/)
      return true
    })
    process.env.STRIPE_TICKETS_WEBHOOK_SECRET = 'not-a-stripe-webhook-secret'
    await assert.rejects(() => attempt('live-badsecret-abcd'), (error: unknown) => {
      assert.ok(error instanceof ConfigError)
      assert.match(error.message, /whsec_/)
      return true
    })
    process.env.STRIPE_TICKETS_WEBHOOK_SECRET = '   '
    await assert.rejects(() => attempt('live-blanksecret-ab'), /whsec_/)
    assert.equal(await getPrisma().inventoryHold.count(), 0)
  } finally {
    restoreTicketEnv(previous)
  }
})

serial('a test Stripe key still creates ticket checkout', async () => {
  await resetDb()
  const { tier } = await createTier({ cap: 2, maxPerOrder: 1 })
  const previous = rememberTicketEnv()
  delete process.env.TICKETS_ALLOW_LIVE_STRIPE
  process.env.STRIPE_SECRET_KEY = 'sk_test_ticket_tests'
  delete process.env.STRIPE_TICKETS_WEBHOOK_SECRET
  try {
    const { createTicketCheckout } = await import('../../lib/tickets/checkout')
    const payments = fakePayments()
    const result = await createTicketCheckout({
      ticketTypeId: tier.id,
      quantity: 1,
      name: 'Test Key',
      email: 'test-key@example.com',
      idempotencyKey: 'test-key-abcdefgh',
      rateSubject: 'test-key',
    }, { payments: payments.payments })
    assert.equal(result.ok, true)

    process.env.STRIPE_SECRET_KEY = 'rk_test_ticket_tests'
    const restricted = await createTicketCheckout({
      ticketTypeId: tier.id,
      quantity: 1,
      name: 'Restricted Test Key',
      email: 'rk-test@example.com',
      idempotencyKey: 'rk-test-abcdefgh',
      rateSubject: 'rk-test',
    }, { payments: payments.payments })
    assert.equal(restricted.ok, true)
  } finally {
    restoreTicketEnv(previous)
  }
})

serial('ticket webhook rejects a livemode that does not match the Stripe key', async () => {
  await resetDb()
  const { tier } = await createTier({ cap: 2, maxPerOrder: 1 })
  const payments = fakePayments()
  assert.equal((await buyer(1, tier.id, payments.payments)).ok, true)
  assert.equal((await buyer(2, tier.id, payments.payments)).ok, true)
  const holds = await getPrisma().inventoryHold.findMany({ orderBy: { buyerEmail: 'asc' } })
  assert.equal(holds.length, 2)
  const previous = rememberTicketEnv()
  try {
    process.env.TICKETS_ALLOW_LIVE_STRIPE = 'yes'
    process.env.STRIPE_TICKETS_WEBHOOK_SECRET = 'whsec_live_tickets'
    process.env.STRIPE_SECRET_KEY = 'sk_live_allowed_for_test'
    const testModeEvent = await postTicketEvent(completedEventPayload(holds[0], false))
    assert.equal(testModeEvent.status, 400)
    const testBody = await testModeEvent.json() as { error?: string }
    assert.match(testBody.error ?? '', /livemode/)
    assert.match(testBody.error ?? '', /live key/)

    delete process.env.TICKETS_ALLOW_LIVE_STRIPE
    process.env.STRIPE_SECRET_KEY = 'sk_test_ticket_tests'
    process.env.STRIPE_TICKETS_WEBHOOK_SECRET = 'whsec_ticket_tests'
    const liveModeEvent = await postTicketEvent(completedEventPayload(holds[1], true))
    assert.equal(liveModeEvent.status, 400)
    const liveBody = await liveModeEvent.json() as { error?: string }
    assert.match(liveBody.error ?? '', /livemode/)
    assert.match(liveBody.error ?? '', /test key/)

    assert.equal(await getPrisma().ticket.count(), 0)
    assert.equal(await getPrisma().order.count(), 0)
    assert.equal(await getPrisma().webhookEvent.count(), 0)
    assert.equal(await getPrisma().inventoryHold.count({ where: { status: 'active' } }), 2)
  } finally {
    restoreTicketEnv(previous)
  }
})

function rememberTicketEnv() {
  return {
    key: process.env.STRIPE_SECRET_KEY,
    allow: process.env.TICKETS_ALLOW_LIVE_STRIPE,
    webhook: process.env.STRIPE_TICKETS_WEBHOOK_SECRET,
  }
}

function restoreTicketEnv(previous: ReturnType<typeof rememberTicketEnv>) {
  if (previous.key === undefined) delete process.env.STRIPE_SECRET_KEY
  else process.env.STRIPE_SECRET_KEY = previous.key
  if (previous.allow === undefined) delete process.env.TICKETS_ALLOW_LIVE_STRIPE
  else process.env.TICKETS_ALLOW_LIVE_STRIPE = previous.allow
  if (previous.webhook === undefined) delete process.env.STRIPE_TICKETS_WEBHOOK_SECRET
  else process.env.STRIPE_TICKETS_WEBHOOK_SECRET = previous.webhook
}

function completedEventPayload(hold: {
  id: string
  quantity: number
  unitPriceCents: number
  admits?: number
  stripeCheckoutSessionId: string | null
}, livemode: boolean) {
  if (!hold.stripeCheckoutSessionId) throw new Error('Hold has no Checkout session')
  return JSON.stringify({
    id: `evt_${livemode ? 'live' : 'test'}_${hold.id}`,
    object: 'event',
    type: 'checkout.session.completed',
    livemode,
    data: {
      object: {
        id: hold.stripeCheckoutSessionId,
        object: 'checkout.session',
        payment_status: 'paid',
        amount_total: buyerFeeQuote(hold.quantity * hold.unitPriceCents, hold.quantity * Math.max(hold.admits ?? 1, 1)).totalCents,
        currency: 'usd',
        payment_intent: `pi_${hold.id}`,
        metadata: { hold_id: hold.id },
      },
    },
  })
}

async function postTicketEvent(payload: string) {
  const secret = process.env.STRIPE_TICKETS_WEBHOOK_SECRET
  if (!secret) throw new Error('Missing STRIPE_TICKETS_WEBHOOK_SECRET in the livemode test')
  const header = getTicketStripe().webhooks.generateTestHeaderString({ payload, secret })
  return postStripeTicketsWebhook(new NextRequest('http://127.0.0.1:3000/api/webhooks/stripe-tickets', {
    method: 'POST',
    headers: {
      'stripe-signature': header,
      'content-type': 'application/json',
    },
    body: payload,
  }))
}
