import './env'
import assert from 'node:assert/strict'
import test from 'node:test'
import { NextRequest } from 'next/server'
import { POST as postScan } from '../../app/api/tickets/scan/route'
import { createSession, hashPassword, SESSION_COOKIE } from '../../lib/admin/auth'
import { getPrisma } from '../../lib/tickets/db'
import { processTicketWebhook } from '../../lib/tickets/webhook'
import { loadSigningKeys, signTicketToken } from '../../lib/tickets/qr'
import { formatWallTime, zonedLocalToUtc } from '../../lib/tickets/zoned-time'
import { scanWindowStatus } from '../../lib/tickets/scan-window'
import { buyer, capturingSender, createTier, fakePayments, paidSession, resetDb, serial } from './helpers'

test('a venue-local cutoff is stored in UTC and reads back as 12:30 AM', () => {
  const utc = zonedLocalToUtc('2099-09-10T00:30', 'America/Chicago')
  assert.ok(utc)
  assert.equal(utc?.toISOString(), '2099-09-10T05:30:00.000Z')
  assert.equal(formatWallTime(utc as Date, 'America/Chicago'), '12:30 AM')
  const status = scanWindowStatus(new Date('2099-09-10T05:30:00.000Z'), {
    opensAt: null,
    cutoffAt: utc,
    timeZone: 'America/Chicago',
  })
  assert.equal(status.open, false)
  assert.equal(status.message, 'Scanning closed at 12:30 AM')
})

async function issuedToken() {
  const { tier, event } = await createTier()
  const payments = fakePayments()
  const mail = capturingSender()
  assert.equal((await buyer(1, tier.id, payments.payments)).ok, true)
  const hold = await getPrisma().inventoryHold.findFirstOrThrow()
  await processTicketWebhook({
    id: `evt_cutoff_${hold.id}`,
    type: 'checkout.session.completed',
    session: paidSession(hold),
  }, { payments: payments.payments, sender: mail.sender })
  const ticket = await getPrisma().ticket.findFirstOrThrow()
  const keys = loadSigningKeys()
  const token = signTicketToken({ tid: ticket.id, eid: ticket.eventId, v: ticket.tokenVersion, kid: keys.kid }, keys)
  return { event, ticket, token }
}

function scan(token: string, cookie: string, override = false) {
  return postScan(new NextRequest('http://localhost/api/tickets/scan', {
    method: 'POST',
    headers: { 'content-type': 'application/json', cookie: `${SESSION_COOKIE}=${cookie}` },
    body: JSON.stringify({ token, override }),
  }))
}

serial('scanning after the cutoff does not check the ticket in, and an admin override is logged', async () => {
  await resetDb()
  const { event, ticket, token } = await issuedToken()
  const prisma = getPrisma()
  const admin = await prisma.adminUser.create({
    data: { email: 'door@lovenrnb.test', passwordHash: await hashPassword('local-test-password'), role: 'admin' },
  })
  const cookie = await createSession(admin.id)
  const before = new Date(Date.now() + 60 * 60 * 1000)
  await prisma.event.update({ where: { id: event.id }, data: { scanCutoffAt: before } })
  const open = await scan(token, cookie)
  assert.equal(open.status, 200)
  assert.equal((await open.json() as { ok: boolean }).ok, true)
  await prisma.ticket.update({ where: { id: ticket.id }, data: { status: 'issued', checkedInAt: null } })

  await prisma.event.update({ where: { id: event.id }, data: { scanCutoffAt: new Date(Date.now() - 60_000) } })
  const closed = await scan(token, cookie)
  const closedBody = await closed.json() as { ok: boolean; reason: string; message: string }
  assert.equal(closedBody.ok, false)
  assert.equal(closedBody.reason, 'scan_closed')
  assert.match(closedBody.message, /Scanning closed at /)
  assert.equal((await prisma.ticket.findUniqueOrThrow({ where: { id: ticket.id } })).status, 'issued')

  const override = await scan(token, cookie, true)
  assert.equal((await override.json() as { ok: boolean }).ok, true)
  assert.equal((await prisma.ticket.findUniqueOrThrow({ where: { id: ticket.id } })).status, 'checked_in')
  const log = await prisma.scanOverride.findFirstOrThrow({ where: { ticketId: ticket.id } })
  assert.equal(log.adminEmail, 'door@lovenrnb.test')
})

serial('two scans of one ticket check it in once', async () => {
  await resetDb()
  const { ticket, token } = await issuedToken()
  const prisma = getPrisma()
  const admin = await prisma.adminUser.create({
    data: { email: 'door-race@lovenrnb.test', passwordHash: await hashPassword('local-test-password'), role: 'admin' },
  })
  const cookie = await createSession(admin.id)
  const [first, second] = await Promise.all([scan(token, cookie), scan(token, cookie)])
  const bodies = await Promise.all([first.json(), second.json()]) as { ok: boolean; reason?: string }[]
  assert.equal(bodies.filter((body) => body.ok).length, 1)
  assert.equal(bodies.filter((body) => body.reason === 'checked_in').length, 1)
  assert.equal((await prisma.ticket.findUniqueOrThrow({ where: { id: ticket.id } })).status, 'checked_in')
})
