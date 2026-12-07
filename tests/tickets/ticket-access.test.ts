import './env'
import assert from 'node:assert/strict'
import test from 'node:test'
import { NextRequest } from 'next/server'
import { POST as postLookup } from '../../app/api/tickets/lookup/route'
import { GET as getQr } from '../../app/api/tickets/qr/[token]/route'
import { POST as postScan } from '../../app/api/tickets/scan/route'
import { createSession, hashPassword, SESSION_COOKIE } from '../../lib/admin/auth'
import { LOOKUP_MESSAGE, codeFromEmail } from '../../lib/tickets/access-code'
import { getPrisma } from '../../lib/tickets/db'
import { decideEntry } from '../../lib/tickets/entry'
import { requestTicketLookup, verifyTicketAccess } from '../../lib/tickets/lookup'
import { listOwnedTickets, mayShowPass } from '../../lib/tickets/owned-tickets'
import { allocatePublicNumber, newPublicNumber } from '../../lib/tickets/public-number'
import { loadSigningKeys, signTicketToken } from '../../lib/tickets/qr'
import { acceptTransfer, startTransfer } from '../../lib/tickets/transfer'
import type { AccessSender } from '../../lib/tickets/access-mail'
import { createTier, resetDb, serial } from './helpers'

const ORIGIN = 'http://127.0.0.1:3000'

function capture(): { send: AccessSender; sent: { to: string; subject: string; text: string; html: string }[] } {
  const sent: { to: string; subject: string; text: string; html: string }[] = []
  const send: AccessSender = async (message) => {
    sent.push(message)
    return 'sent'
  }
  return { send, sent }
}

async function issuedTicket(email: string, startsAt = new Date('2099-09-10T02:00:00.000Z')) {
  const { event, tier } = await createTier({ doorsAt: startsAt })
  const prisma = getPrisma()
  const order = await prisma.order.create({
    data: {
      publicNumber: newPublicNumber(false),
      eventId: event.id,
      email,
      name: 'Guest',
      status: 'paid',
      faceCents: 2000,
      totalCents: 2349,
    },
  })
  const item = await prisma.orderItem.create({
    data: {
      orderId: order.id,
      ticketTypeId: tier.id,
      quantity: 1,
      admits: 1,
      unitPriceCents: 2000,
      lineTotalCents: 2000,
    },
  })
  const ticket = await prisma.ticket.create({
    data: {
      eventId: event.id,
      orderId: order.id,
      orderItemId: item.id,
      ticketTypeId: tier.id,
      ownerEmail: email,
      ownerName: 'Guest',
      status: 'issued',
      tokenVersion: 1,
    },
  })
  return { event, order, ticket }
}

test('new public order references are unguessable base32, not a counter', () => {
  const first = newPublicNumber(false, Buffer.from('0123456789abcdef', 'hex'))
  const second = newPublicNumber(false, Buffer.from('fedcba9876543210', 'hex'))
  assert.match(first, /^LNR-[A-Z2-7]{12}$/)
  assert.match(newPublicNumber(true), /^SAMPLE-[A-Z2-7]{12}$/)
  assert.notEqual(first, second)
  assert.equal(Number.isInteger(Number(first.slice(4))), false)
})

test('a pass is shown only to the verified owner email', () => {
  assert.equal(mayShowPass(null, 'ada@example.com'), false)
  assert.equal(mayShowPass('other@example.com', 'ada@example.com'), false)
  assert.equal(mayShowPass('Ada@Example.com', 'ada@example.com'), true)
})

test('a QR image URL rejects a ticket id and an order number', async () => {
  const keys = loadSigningKeys()
  const token = signTicketToken({ tid: 'ticket_real', eid: 'event_real', v: 1, kid: keys.kid }, keys)
  const qr = (value: string) => getQr(
    new NextRequest(`http://127.0.0.1:3000/api/tickets/qr/${value}`),
    { params: Promise.resolve({ token: value }) },
  )
  assert.equal((await qr('ticket_real')).status, 404)
  assert.equal((await qr('LNR-10001')).status, 404)
  assert.equal((await qr(orderIdStandIn())).status, 404)
  const allowed = await qr(token)
  assert.equal(allowed.status, 200)
  assert.equal(allowed.headers.get('content-type'), 'image/png')
})

function orderIdStandIn() {
  return 'ckorderidwithoutasignature'
}

serial('an order number never reveals tickets, and lookup responses match', async () => {
  await resetDb()
  const { order, ticket } = await issuedTicket('ada@example.com')
  const ip = '203.0.113.10'
  const orderOnly = capture()
  const byNumber = await requestTicketLookup({
    email: '',
    orderNumber: order.publicNumber,
    ip,
    origin: ORIGIN,
    send: orderOnly.send,
  })
  assert.deepEqual(byNumber, { status: 200, message: LOOKUP_MESSAGE })
  assert.equal(orderOnly.sent.length, 0)
  assert.equal('tickets' in byNumber, false)
  assert.equal(JSON.stringify(byNumber).includes(ticket.id), false)

  const knownMail = capture()
  const unknownMail = capture()
  const known = await requestTicketLookup({
    email: 'Ada@Example.com',
    orderNumber: order.publicNumber,
    ip: '203.0.113.11',
    origin: ORIGIN,
    send: knownMail.send,
  })
  const unknown = await requestTicketLookup({
    email: 'nobody@example.com',
    orderNumber: order.publicNumber,
    ip: '203.0.113.12',
    origin: ORIGIN,
    send: unknownMail.send,
  })
  assert.deepEqual(known, unknown)
  assert.equal(known.message, 'If we found tickets for that email, we sent a link')
  assert.equal(Object.keys(known).sort().join(), 'message,status')
  assert.equal(knownMail.sent.length, 1)
  assert.equal(unknownMail.sent.length, 0)
  assert.equal(knownMail.sent[0].to, 'ada@example.com')
  assert.doesNotMatch(knownMail.sent[0].text, /\/pass\/|qr code/i)
  assert.doesNotMatch(knownMail.sent[0].html, /\/pass\//)
  const code = codeFromEmail(knownMail.sent[0].text)
  assert.match(code, /^\d{6}$/)
  const stored = await getPrisma().ticketAccessCode.findFirstOrThrow({ where: { email: 'ada@example.com' } })
  assert.notEqual(stored.codeHash, code)
  assert.notEqual(stored.codeSalt, code)
  assert.equal(stored.codeHash.length, 64)
  const audits = await getPrisma().ticketAccessAudit.findMany({ where: { action: 'lookup' } })
  assert.ok(audits.length >= 2)
  assert.equal(audits.every((row) => row.emailHash === null || !row.emailHash.includes('@')), true)

  const routeIp = '203.0.113.40'
  const call = (body: object) => postLookup(new NextRequest('http://127.0.0.1:3000/api/tickets/lookup', {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-forwarded-for': routeIp },
    body: JSON.stringify(body),
  }))
  const knownResponse = await call({ email: 'ada@example.com', orderNumber: order.publicNumber })
  const unknownResponse = await call({ email: 'missing-route@example.com', orderNumber: order.publicNumber })
  const numberResponse = await call({ orderNumber: order.publicNumber })
  assert.equal(knownResponse.status, unknownResponse.status)
  assert.equal(numberResponse.status, knownResponse.status)
  const knownBody = await knownResponse.json()
  const unknownBody = await unknownResponse.json()
  const numberBody = await numberResponse.json()
  assert.deepEqual(knownBody, unknownBody)
  assert.deepEqual(numberBody, knownBody)
  assert.deepEqual(knownBody, { message: LOOKUP_MESSAGE })
  assert.equal(JSON.stringify(knownBody).includes(ticket.id), false)
})

serial('a lookup code expires and can be used once', async () => {
  await resetDb()
  await issuedTicket('ada@example.com')
  const now = new Date('2026-06-01T12:00:00.000Z')
  const mail = capture()
  await requestTicketLookup({
    email: 'ada@example.com',
    ip: '203.0.113.20',
    origin: ORIGIN,
    send: mail.send,
    now,
  })
  const code = codeFromEmail(mail.sent[0].text)
  const expired = await verifyTicketAccess({
    email: 'ada@example.com',
    code,
    ip: '203.0.113.21',
    now: new Date(now.getTime() + 16 * 60 * 1000),
  })
  assert.equal(expired.ok, false)
  const freshMail = capture()
  await requestTicketLookup({
    email: 'ada@example.com',
    ip: '203.0.113.22',
    origin: ORIGIN,
    send: freshMail.send,
    now,
  })
  const freshCode = codeFromEmail(freshMail.sent[0].text)
  const first = await verifyTicketAccess({
    email: 'ada@example.com',
    code: freshCode,
    ip: '203.0.113.23',
    now: new Date(now.getTime() + 60_000),
  })
  assert.equal(first.ok, true)
  if (!first.ok) return
  const tickets = await listOwnedTickets('ada@example.com')
  assert.equal(tickets.length, 1)
  assert.ok(tickets[0].signedToken)
  const again = await verifyTicketAccess({
    email: 'ada@example.com',
    code: freshCode,
    ip: '203.0.113.24',
    now: new Date(now.getTime() + 120_000),
  })
  assert.equal(again.ok, false)
  const stranger = await listOwnedTickets('stranger@example.com')
  assert.deepEqual(stranger, [])
})

serial('accepting a transfer voids the old QR and the scanner rejects it', async () => {
  await resetDb()
  const { ticket } = await issuedTicket('ada@example.com')
  const keys = loadSigningKeys()
  const oldToken = signTicketToken({ tid: ticket.id, eid: ticket.eventId, v: 1, kid: keys.kid }, keys)
  const mail = capture()
  const started = await startTransfer({
    ticketId: ticket.id,
    toEmail: 'Bea@Example.com',
    actorEmail: 'ada@example.com',
    actorVerified: true,
    ip: '203.0.113.30',
    origin: ORIGIN,
    send: mail.send,
  })
  assert.equal(started.ok, true)
  assert.deepEqual(mail.sent.map((message) => message.to).sort(), ['ada@example.com', 'bea@example.com'])
  const offer = mail.sent.find((message) => message.to === 'bea@example.com')
  assert.ok(offer)
  assert.match(offer.text, /Code: \d{6}/)
  assert.equal(mail.sent.find((message) => message.to === 'ada@example.com')?.text.includes('Code:'), false)
  const code = codeFromEmail(offer.text)
  const accepted = await acceptTransfer({
    email: 'bea@example.com',
    code,
    ip: '203.0.113.31',
    origin: ORIGIN,
    send: mail.send,
  })
  assert.equal(accepted.ok, true)
  const saved = await getPrisma().ticket.findUniqueOrThrow({ where: { id: ticket.id } })
  assert.equal(saved.ownerEmail, 'bea@example.com')
  assert.equal(saved.tokenVersion, 2)
  assert.equal(saved.status, 'issued')
  const decision = await decideEntry(oldToken)
  assert.equal(decision.ok, false)
  if (!decision.ok) assert.equal(decision.reason, 'transferred')
  const prisma = getPrisma()
  const admin = await prisma.adminUser.create({
    data: {
      email: `door-transfer-${ticket.id}@lovenrnb.test`,
      passwordHash: await hashPassword('local-test-password'),
      role: 'admin',
    },
  })
  const cookie = await createSession(admin.id)
  const scan = await postScan(new NextRequest('http://127.0.0.1:3000/api/tickets/scan', {
    method: 'POST',
    headers: { 'content-type': 'application/json', cookie: `${SESSION_COOKIE}=${cookie}` },
    body: JSON.stringify({ token: oldToken }),
  }))
  const body = await scan.json() as { ok: boolean; reason: string }
  assert.equal(body.ok, false)
  assert.equal(body.reason, 'transferred')
  assert.equal((await prisma.ticket.findUniqueOrThrow({ where: { id: ticket.id } })).status, 'issued')
  const nextToken = signTicketToken({ tid: ticket.id, eid: ticket.eventId, v: 2, kid: keys.kid }, keys)
  const next = await decideEntry(nextToken)
  assert.equal(next.ok, true)
  const recipientMail = mail.sent.filter((message) => message.to === 'bea@example.com').at(-1)
  const senderMail = mail.sent.filter((message) => message.to === 'ada@example.com').at(-1)
  assert.match(recipientMail?.text ?? '', /\/pass\//)
  assert.doesNotMatch(senderMail?.text ?? '', /\/pass\//)
  assert.equal((senderMail?.text ?? '').includes(oldToken), false)
  const log = await prisma.ticketTransferLog.findMany({ where: { ticketId: ticket.id }, orderBy: { createdAt: 'asc' } })
  assert.deepEqual(log.map((row) => row.action), ['started', 'accepted'])
  assert.equal(log[0].fromEmail, 'ada@example.com')
  assert.equal(log[0].toEmail, 'bea@example.com')
  assert.ok(log[0].createdAt)
  assert.equal(log[1].fromEmail, 'ada@example.com')
  assert.equal(log[1].toEmail, 'bea@example.com')
})

serial('a signed-in recipient accepts a transfer without the emailed code', async () => {
  await resetDb()
  const { ticket } = await issuedTicket('ada@example.com')
  const mail = capture()
  const started = await startTransfer({
    ticketId: ticket.id,
    toEmail: 'bea@example.com',
    actorEmail: 'ada@example.com',
    actorVerified: true,
    ip: '203.0.113.50',
    origin: ORIGIN,
    send: mail.send,
  })
  assert.equal(started.ok, true)
  const pending = await getPrisma().ticketTransfer.findFirstOrThrow({ where: { ticketId: ticket.id, status: 'pending' } })
  const accepted = await acceptTransfer({
    transferId: pending.id,
    clerkVerifiedEmail: 'Bea@Example.com',
    ip: '203.0.113.51',
    origin: ORIGIN,
    send: mail.send,
  })
  assert.equal(accepted.ok, true)
  const saved = await getPrisma().ticket.findUniqueOrThrow({ where: { id: ticket.id } })
  assert.equal(saved.ownerEmail, 'bea@example.com')
  assert.equal(saved.tokenVersion, 2)
})

serial('a checked-in ticket and a started event cannot be transferred', async () => {
  await resetDb()
  const checked = await issuedTicket('ada@example.com')
  await getPrisma().ticket.update({
    where: { id: checked.ticket.id },
    data: { status: 'checked_in', checkedInAt: new Date() },
  })
  const denied = await startTransfer({
    ticketId: checked.ticket.id,
    toEmail: 'bea@example.com',
    actorEmail: 'ada@example.com',
    actorVerified: true,
    ip: '203.0.113.32',
    origin: ORIGIN,
    send: capture().send,
  })
  assert.equal(denied.ok, false)
  if (!denied.ok) assert.equal(denied.error, 'not_transferable')
  const unchanged = await getPrisma().ticket.findUniqueOrThrow({ where: { id: checked.ticket.id } })
  assert.equal(unchanged.tokenVersion, 1)
  assert.equal(unchanged.ownerEmail, 'ada@example.com')

  const started = await issuedTicket('ada@example.com', new Date('2020-01-01T00:00:00.000Z'))
  const late = await startTransfer({
    ticketId: started.ticket.id,
    toEmail: 'bea@example.com',
    actorEmail: 'ada@example.com',
    actorVerified: true,
    ip: '203.0.113.33',
    origin: ORIGIN,
    send: capture().send,
  })
  assert.equal(late.ok, false)
  if (!late.ok) assert.equal(late.error, 'not_transferable')
  const outsider = await startTransfer({
    ticketId: started.ticket.id,
    toEmail: 'bea@example.com',
    actorEmail: 'bea@example.com',
    actorVerified: false,
    ip: '203.0.113.34',
    origin: ORIGIN,
    send: capture().send,
  })
  assert.equal(outsider.ok, false)
  if (!outsider.ok) assert.equal(outsider.error, 'forbidden')
})

serial('new orders allocate an unguessable public number', async () => {
  await resetDb()
  const number = await getPrisma().$transaction((tx) => allocatePublicNumber(tx, false))
  assert.match(number, /^LNR-[A-Z2-7]{12}$/)
})
