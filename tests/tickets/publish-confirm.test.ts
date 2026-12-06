import './env'
import assert from 'node:assert/strict'
import { NextRequest } from 'next/server'
import { POST as postEvent } from '../../app/api/admin/events/route'
import { PATCH as patchEvent } from '../../app/api/admin/events/[id]/route'
import { POST as postPublish } from '../../app/api/admin/events/[id]/publish/route'
import { createSession, hashPassword, SESSION_COOKIE } from '../../lib/admin/auth'
import { getPrisma } from '../../lib/tickets/db'
import { getPublicEventBySlug, listPublicEvents } from '../../lib/tickets/catalog'
import { createTier, resetDb, serial } from './helpers'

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

serial('publishing confirms the event, and a draft stays off the public page', async () => {
  await resetDb()
  const prisma = getPrisma()
  const admin = await prisma.adminUser.create({
    data: {
      email: 'publish@lovenrnb.test',
      passwordHash: await hashPassword('local-test-password'),
      role: 'admin',
    },
  })
  const cookie = await createSession(admin.id)
  const { venue, event, tier } = await createTier({
    confirmation: 'unconfirmed',
    status: 'draft',
    slug: 'draft-night',
  })
  const listedBefore = await listPublicEvents()
  assert.equal(listedBefore.some((row) => row.slug === 'draft-night'), false)
  assert.equal(await getPublicEventBySlug('draft-night'), null)

  const forced = await postEvent(authed('http://localhost/api/admin/events', cookie, {
    venueId: venue.id,
    name: 'Created as confirmed',
    slug: 'created-confirmed',
    agePolicy: '21+',
    startsAt: '2099-09-10T02:00:00.000Z',
    doorsAt: '2099-09-10T02:00:00.000Z',
    status: 'published',
    salesMode: 'onsale',
    confirmation: 'founder_confirmed',
    feeMode: 'all_in',
  }))
  assert.equal(forced.status, 201)
  const created = await forced.json() as { id: string; confirmation: string; status: string }
  assert.equal(created.confirmation, 'unconfirmed')
  assert.equal(await getPublicEventBySlug('created-confirmed'), null)

  const kept = await patchEvent(
    authed(`http://localhost/api/admin/events/${event.id}`, cookie, { confirmation: 'founder_confirmed', name: 'Draft night' }, 'PATCH'),
    { params: Promise.resolve({ id: event.id }) },
  )
  assert.equal(kept.status, 200)
  assert.equal((await kept.json() as { confirmation: string }).confirmation, 'unconfirmed')
  assert.equal(await getPublicEventBySlug('draft-night'), null)

  const noTicket = await postPublish(
    authed(`http://localhost/api/admin/events/${created.id}/publish`, cookie, { action: 'publish' }),
    { params: Promise.resolve({ id: created.id }) },
  )
  assert.equal(noTicket.status, 400)
  assert.match(((await noTicket.json()) as { error: string }).error, /sellable ticket/)
  assert.equal((await prisma.event.findUniqueOrThrow({ where: { id: created.id } })).confirmation, 'unconfirmed')

  await prisma.ticketType.create({
    data: {
      eventId: created.id,
      name: 'Comp',
      kind: 'comp',
      priceCents: 0,
      inventoryCap: 4,
      admits: 1,
      maxPerOrder: 2,
    },
  })
  const compOnly = await postPublish(
    authed(`http://localhost/api/admin/events/${created.id}/publish`, cookie, { action: 'publish' }),
    { params: Promise.resolve({ id: created.id }) },
  )
  assert.equal(compOnly.status, 400)

  await prisma.venue.update({ where: { id: venue.id }, data: { postalCode: '   ' } })
  const noZip = await postPublish(
    authed(`http://localhost/api/admin/events/${event.id}/publish`, cookie, { action: 'publish' }),
    { params: Promise.resolve({ id: event.id }) },
  )
  assert.equal(noZip.status, 400)
  assert.match(((await noZip.json()) as { error: string }).error, /ZIP/)
  const stillDraft = await prisma.event.findUniqueOrThrow({ where: { id: event.id } })
  assert.equal(stillDraft.status, 'draft')
  assert.equal(stillDraft.confirmation, 'unconfirmed')
  assert.equal(stillDraft.name, 'Draft night')

  await prisma.venue.update({ where: { id: venue.id }, data: { postalCode: '77002', address: '100 Sample Street' } })
  const published = await postPublish(
    authed(`http://localhost/api/admin/events/${event.id}/publish`, cookie, { action: 'publish' }),
    { params: Promise.resolve({ id: event.id }) },
  )
  assert.equal(published.status, 200)
  const body = await published.json() as { status: string; confirmation: string; publishedAt: string }
  assert.equal(body.status, 'published')
  assert.equal(body.confirmation, 'founder_confirmed')
  assert.equal((await getPublicEventBySlug('draft-night'))?.name, 'Draft night')
  assert.equal((await listPublicEvents()).some((row) => row.slug === 'draft-night'), true)
  assert.ok(tier.id)

  const firstPublishedAt = (await prisma.event.findUniqueOrThrow({ where: { id: event.id } })).publishedAt
  const again = await postPublish(
    authed(`http://localhost/api/admin/events/${event.id}/publish`, cookie, { action: 'publish' }),
    { params: Promise.resolve({ id: event.id }) },
  )
  assert.equal(again.status, 200)
  const second = await prisma.event.findUniqueOrThrow({ where: { id: event.id } })
  assert.equal(second.publishedAt?.toISOString(), firstPublishedAt?.toISOString())
  assert.equal(second.name, 'Draft night')

  const hidden = await createTier({ confirmation: 'unconfirmed', status: 'published', slug: 'already-published' })
  assert.equal(await getPublicEventBySlug('already-published'), null)
  const confirmed = await postPublish(
    authed(`http://localhost/api/admin/events/${hidden.event.id}/publish`, cookie, { action: 'publish' }),
    { params: Promise.resolve({ id: hidden.event.id }) },
  )
  assert.equal(confirmed.status, 200)
  const live = await prisma.event.findUniqueOrThrow({ where: { id: hidden.event.id } })
  assert.equal(live.confirmation, 'founder_confirmed')
  assert.equal(live.name, hidden.event.name)
  assert.equal(live.startsAt.toISOString(), hidden.event.startsAt.toISOString())
  assert.equal(live.publishedAt?.toISOString(), hidden.event.publishedAt?.toISOString())
  assert.equal((await getPublicEventBySlug('already-published'))?.name, hidden.event.name)

  const unpublished = await postPublish(
    authed(`http://localhost/api/admin/events/${event.id}/publish`, cookie, { action: 'unpublish' }),
    { params: Promise.resolve({ id: event.id }) },
  )
  assert.equal(unpublished.status, 200)
  const draft = await unpublished.json() as { status: string; confirmation: string }
  assert.equal(draft.status, 'draft')
  assert.equal(draft.confirmation, 'founder_confirmed')
  assert.equal(await getPublicEventBySlug('draft-night'), null)
  assert.equal((await listPublicEvents()).some((row) => row.slug === 'draft-night'), false)
})
