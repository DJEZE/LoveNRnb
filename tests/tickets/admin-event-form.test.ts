import './env'
import assert from 'node:assert/strict'
import { NextRequest } from 'next/server'
import { POST as postEvent } from '../../app/api/admin/events/route'
import { PATCH as patchEvent } from '../../app/api/admin/events/[id]/route'
import { POST as postTier, } from '../../app/api/admin/ticket-types/route'
import { PATCH as patchTier } from '../../app/api/admin/ticket-types/[id]/route'
import { createSession, hashPassword, SESSION_COOKIE } from '../../lib/admin/auth'
import { getPrisma } from '../../lib/tickets/db'
import { resetDb, serial } from './helpers'

function authed(url: string, cookie: string, body: unknown, method = 'POST') {
  return new NextRequest(url, {
    method,
    headers: {
      'content-type': 'application/json',
      cookie: `${SESSION_COOKIE}=${cookie}`,
    },
    body: JSON.stringify(body),
  })
}

serial('saving images does not confirm an event, and capacity must be a positive integer', async () => {
  await resetDb()
  const prisma = getPrisma()
  const admin = await prisma.adminUser.create({
    data: {
      email: 'form@lovenrnb.test',
      passwordHash: await hashPassword('local-test-password'),
      role: 'admin',
    },
  })
  const cookie = await createSession(admin.id)
  const venue = await prisma.venue.create({
    data: {
      name: 'The Example Hall',
      address: '100 Sample Street',
      city: 'Houston',
      state: 'TX',
      postalCode: '77002',
      timezone: 'America/New_York',
    },
  })
  const created = await postEvent(authed('http://localhost/api/admin/events', cookie, {
    venueId: venue.id,
    name: 'Central night',
    slug: 'central-night',
    ageMinimum: 21,
    startsAt: '2026-06-16T02:00:00.000Z',
    doorsAt: '2026-06-16T02:00:00.000Z',
    status: 'draft',
    salesMode: 'onsale',
    confirmation: 'founder_confirmed',
    feeMode: 'all_in',
  }))
  assert.equal(created.status, 201)
  const event = await created.json() as { id: string; confirmation: string; startsAt: string }
  assert.equal(event.confirmation, 'unconfirmed')
  assert.equal(event.startsAt, '2026-06-16T02:00:00.000Z')

  const saved = await patchEvent(
    authed(`http://localhost/api/admin/events/${event.id}`, cookie, {
      heroImageUrl: 'https://blob.example/events/large-photo.jpg',
      flyerUrl: JSON.stringify(['https://blob.example/events/extra.jpg']),
      confirmation: 'founder_confirmed',
      founderConfirmed: true,
    }, 'PATCH'),
    { params: Promise.resolve({ id: event.id }) },
  )
  assert.equal(saved.status, 200)
  const afterUpload = await saved.json() as { confirmation: string; heroImageUrl: string }
  assert.equal(afterUpload.confirmation, 'unconfirmed')
  assert.equal(afterUpload.heroImageUrl, 'https://blob.example/events/large-photo.jpg')
  assert.equal((await prisma.event.findUniqueOrThrow({ where: { id: event.id } })).confirmation, 'unconfirmed')

  for (const inventoryCap of [0, -3, 1.5, '12.5', '']) {
    const rejected = await postTier(authed('http://localhost/api/admin/ticket-types', cookie, {
      eventId: event.id,
      name: 'GA',
      kind: 'ga',
      priceCents: 2500,
      inventoryCap,
      admits: 1,
      maxPerOrder: 8,
    }))
    assert.equal(rejected.status, 400, `expected 400 for capacity ${JSON.stringify(inventoryCap)}`)
    const body = await rejected.json() as { error: string }
    assert.match(body.error, /capacity|inventoryCap/i)
  }

  const accepted = await postTier(authed('http://localhost/api/admin/ticket-types', cookie, {
    eventId: event.id,
    name: 'GA',
    kind: 'ga',
    priceCents: 2500,
    inventoryCap: 12,
    admits: 1,
    maxPerOrder: 8,
  }))
  assert.equal(accepted.status, 201)
  const tier = await accepted.json() as { id: string; inventoryCap: number }
  assert.equal(tier.inventoryCap, 12)

  const badPatch = await patchTier(
    authed(`http://localhost/api/admin/ticket-types/${tier.id}`, cookie, { inventoryCap: 0 }, 'PATCH'),
    { params: Promise.resolve({ id: tier.id }) },
  )
  assert.equal(badPatch.status, 400)
  assert.equal((await prisma.ticketType.findUniqueOrThrow({ where: { id: tier.id } })).inventoryCap, 12)

  await prisma.adminSession.deleteMany()
  await prisma.adminUser.deleteMany()
})
