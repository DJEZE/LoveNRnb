import './env'
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { NextRequest } from 'next/server'
import { POST as postVenue } from '../../app/api/admin/venues/route'
import { POST as postEvent } from '../../app/api/admin/events/route'
import { POST as postTier } from '../../app/api/admin/ticket-types/route'
import { POST as postPublish } from '../../app/api/admin/events/[id]/publish/route'
import { createSession, hashPassword, SESSION_COOKIE } from '../../lib/admin/auth'
import { displayNameFromEmail } from '../../lib/admin/display-name'
import { getPrisma } from '../../lib/tickets/db'
import { listPublicEvents } from '../../lib/tickets/catalog'
import { buyer, fakePayments, resetDb, serial } from './helpers'

test('admin greeting uses the email name without a space before the period', () => {
  assert.equal(displayNameFromEmail('qa@lovenrnb.com'), 'Qa')
  assert.equal(displayNameFromEmail('qa.@lovenrnb.com'), 'Qa')
  assert.equal(displayNameFromEmail('eze@lovenrnb.com'), 'Eze')
  assert.equal(displayNameFromEmail('qa.admin@lovenrnb.com'), 'Qa Admin')
  assert.equal(`Welcome back, ${displayNameFromEmail('qa@lovenrnb.com')}.`, 'Welcome back, Qa.')
})

function authed(url: string, cookie: string, body: unknown) {
  return new NextRequest(url, {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      cookie: `${SESSION_COOKIE}=${cookie}`,
    },
    body: JSON.stringify(body),
  })
}

serial('venue address and ZIP are required, blank tier descriptions are kept, and unconfirmed events are not sellable', async () => {
  await resetDb()
  const prisma = getPrisma()
  await prisma.adminSession.deleteMany()
  await prisma.adminUser.deleteMany()
  const admin = await prisma.adminUser.create({
    data: {
      email: 'qa@lovenrnb.com',
      passwordHash: await hashPassword('local-test-password'),
      role: 'admin',
    },
  })
  const cookie = await createSession(admin.id)

  const missingAddress = await postVenue(authed('http://localhost/api/admin/venues', cookie, {
    name: 'Hall',
    city: 'Houston',
    state: 'TX',
    postalCode: '77002',
    timezone: 'America/Chicago',
  }))
  assert.equal(missingAddress.status, 400)
  assert.match(((await missingAddress.json()) as { error: string }).error, /address/)

  const missingZip = await postVenue(authed('http://localhost/api/admin/venues', cookie, {
    name: 'Hall',
    address: '100 Sample Street',
    city: 'Houston',
    state: 'TX',
    postalCode: '   ',
    timezone: 'America/Chicago',
  }))
  assert.equal(missingZip.status, 400)
  assert.match(((await missingZip.json()) as { error: string }).error, /postalCode/)

  const venueRes = await postVenue(authed('http://localhost/api/admin/venues', cookie, {
    name: 'The Example Hall',
    address: '100 Sample Street',
    city: 'Houston',
    state: 'TX',
    postalCode: '77002',
    timezone: 'America/Chicago',
  }))
  assert.equal(venueRes.status, 201)
  const venue = await venueRes.json() as { id: string; address: string; postalCode: string }
  assert.equal(venue.address, '100 Sample Street')
  assert.equal(venue.postalCode, '77002')

  const eventRes = await postEvent(authed('http://localhost/api/admin/events', cookie, {
    venueId: venue.id,
    name: 'Phone night',
    slug: 'phone-night',
    description: '   ',
    agePolicy: '18+',
    startsAt: '2099-09-10T02:00:00.000Z',
    doorsAt: '2099-09-10T02:00:00.000Z',
    status: 'draft',
    salesMode: 'onsale',
    confirmation: 'unconfirmed',
    feeMode: 'all_in',
  }))
  assert.equal(eventRes.status, 201)
  const event = await eventRes.json() as { id: string; confirmation: string; description: string; ageMinimum: number; agePolicy: string }
  assert.equal(event.confirmation, 'unconfirmed')
  assert.equal(event.description, '')
  assert.equal(event.ageMinimum, 18)
  assert.equal(event.agePolicy, '18+')

  const badAge = await postEvent(authed('http://localhost/api/admin/events', cookie, {
    venueId: venue.id,
    name: 'All ages night',
    slug: 'all-ages-night',
    agePolicy: 'all ages',
    startsAt: '2099-09-10T02:00:00.000Z',
    doorsAt: '2099-09-10T02:00:00.000Z',
    status: 'draft',
    salesMode: 'onsale',
    feeMode: 'all_in',
  }))
  assert.equal(badAge.status, 400)

  const noKind = await postTier(authed('http://localhost/api/admin/ticket-types', cookie, {
    eventId: event.id,
    name: 'GA',
    description: '',
    priceCents: 2500,
    inventoryCap: 10,
    admits: 1,
    maxPerOrder: 8,
  }))
  assert.equal(noKind.status, 400)
  assert.match(((await noKind.json()) as { error: string }).error, /kind/)

  const blankDescription = await postTier(authed('http://localhost/api/admin/ticket-types', cookie, {
    eventId: event.id,
    name: 'General Admission',
    kind: 'ga',
    description: '   ',
    priceCents: 2500,
    inventoryCap: 40,
    admits: 1,
    maxPerOrder: 8,
  }))
  assert.equal(blankDescription.status, 201)
  const tier = await blankDescription.json() as { id: string; kind: string; description: string | null }
  assert.equal(tier.kind, 'ga')
  assert.equal(tier.description, null)

  const badKind = await postTier(authed('http://localhost/api/admin/ticket-types', cookie, {
    eventId: event.id,
    name: 'Nope',
    kind: 'general',
    priceCents: 1000,
    inventoryCap: 10,
    admits: 1,
    maxPerOrder: 4,
  }))
  assert.equal(badKind.status, 400)

  assert.equal((await listPublicEvents()).some((row) => row.slug === 'phone-night'), false)
  const hiddenBuy = await buyer(1, tier.id, fakePayments().payments)
  assert.equal(hiddenBuy.ok, false)
  if (!hiddenBuy.ok) assert.equal(hiddenBuy.status, 404)

  const published = await postPublish(
    authed(`http://localhost/api/admin/events/${event.id}/publish`, cookie, { action: 'publish' }),
    { params: Promise.resolve({ id: event.id }) },
  )
  assert.equal(published.status, 200)
  const publishedBody = await published.json() as { status: string; confirmation: string }
  assert.equal(publishedBody.status, 'published')
  assert.equal(publishedBody.confirmation, 'founder_confirmed')
  assert.equal((await listPublicEvents()).some((row) => row.slug === 'phone-night'), true)

  await prisma.adminSession.deleteMany()
  await prisma.adminUser.deleteMany()
})
