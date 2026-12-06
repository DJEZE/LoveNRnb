import './env'
import assert from 'node:assert/strict'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import test from 'node:test'
import { NextRequest } from 'next/server'
import { POST as postEvent } from '../../app/api/admin/events/route'
import { GET as getEvent, PATCH as patchEvent } from '../../app/api/admin/events/[id]/route'
import { POST as postDuplicate } from '../../app/api/admin/events/[id]/duplicate/route'
import { EventAbout } from '../../components/event/AboutBlock'
import { createSession, hashPassword, SESSION_COOKIE } from '../../lib/admin/auth'
import { SHORT_DESCRIPTION_TOO_LONG } from '../../lib/admin/tickets'
import { getPrisma } from '../../lib/tickets/db'
import { getPublicEventBySlug } from '../../lib/tickets/catalog'
import { eventAboutText } from '../../lib/tickets/event-display'
import { createTier, resetDb, serial } from './helpers'

function authed(url: string, cookie: string, method: string, body?: unknown) {
  return new NextRequest(url, {
    method,
    headers: {
      'content-type': 'application/json',
      cookie: `${SESSION_COOKIE}=${cookie}`,
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  })
}

const fullDescription = [
  'Doors at 9. The room stays open until 2.',
  '',
  'Lineup',
  'Ada — DJ',
  'Bea — Host',
  '',
  'More at https://lovenrnb.com/e/sample',
  '<script>alert(1)</script>',
].join('\n')

serial('short description allows 140 characters and rejects 141', async () => {
  await resetDb()
  const prisma = getPrisma()
  await prisma.adminSession.deleteMany()
  await prisma.adminUser.deleteMany()
  const { venue, event } = await createTier({ slug: 'description-night' })
  const admin = await prisma.adminUser.create({
    data: {
      email: 'copy@lovenrnb.test',
      passwordHash: await hashPassword('local-test-password'),
      role: 'admin',
    },
  })
  const cookie = await createSession(admin.id)
  const exact = 'a'.repeat(140)

  const created = await postEvent(authed('http://localhost/api/admin/events', cookie, 'POST', {
    venueId: venue.id,
    name: 'Exactly 140',
    slug: 'exactly-140',
    description: `  ${exact}  `,
    ageMinimum: 21,
    startsAt: '2099-09-10T02:00:00.000Z',
    doorsAt: '2099-09-10T02:00:00.000Z',
    status: 'draft',
    salesMode: 'onsale',
    feeMode: 'all_in',
  }))
  assert.equal(created.status, 201)
  const createdBody = await created.json() as { description: string }
  assert.equal(createdBody.description, exact)
  assert.equal(createdBody.description.length, 140)

  const patched = await patchEvent(
    authed(`http://localhost/api/admin/events/${event.id}`, cookie, 'PATCH', {
      description: ` ${'b'.repeat(140)} `,
    }),
    { params: Promise.resolve({ id: event.id }) },
  )
  assert.equal(patched.status, 200)
  assert.equal((await patched.json() as { description: string }).description, 'b'.repeat(140))

  const tooLongPost = await postEvent(authed('http://localhost/api/admin/events', cookie, 'POST', {
    venueId: venue.id,
    name: 'Too long',
    slug: 'too-long-blurb',
    description: 'c'.repeat(141),
    ageMinimum: 21,
    startsAt: '2099-09-10T02:00:00.000Z',
    doorsAt: '2099-09-10T02:00:00.000Z',
    status: 'draft',
    salesMode: 'onsale',
    feeMode: 'all_in',
  }))
  assert.equal(tooLongPost.status, 400)
  const postError = (await tooLongPost.json() as { error: string }).error
  assert.equal(postError, SHORT_DESCRIPTION_TOO_LONG)
  assert.match(postError, /140/)
  assert.match(postError, /shorten/i)
  assert.equal(await prisma.event.findUnique({ where: { slug: 'too-long-blurb' } }), null)

  await prisma.event.update({
    where: { id: event.id },
    data: { description: 'z'.repeat(180), name: 'Keep this name' },
  })
  const loaded = await getEvent(
    authed(`http://localhost/api/admin/events/${event.id}`, cookie, 'GET'),
    { params: Promise.resolve({ id: event.id }) },
  )
  assert.equal(loaded.status, 200)
  assert.equal((await loaded.json() as { description: string }).description, 'z'.repeat(180))

  const rejected = await patchEvent(
    authed(`http://localhost/api/admin/events/${event.id}`, cookie, 'PATCH', {
      description: 'c'.repeat(141),
      name: 'Should not stick',
    }),
    { params: Promise.resolve({ id: event.id }) },
  )
  assert.equal(rejected.status, 400)
  assert.match((await rejected.json() as { error: string }).error, /shorten/i)
  const unchanged = await prisma.event.findUniqueOrThrow({ where: { id: event.id } })
  assert.equal(unchanged.description, 'z'.repeat(180))
  assert.equal(unchanged.name, 'Keep this name')
})

serial('full description saves with line breaks and round-trips', async () => {
  await resetDb()
  const prisma = getPrisma()
  await prisma.adminSession.deleteMany()
  await prisma.adminUser.deleteMany()
  const { event } = await createTier({ slug: 'full-description-night' })
  const admin = await prisma.adminUser.create({
    data: {
      email: 'full@lovenrnb.test',
      passwordHash: await hashPassword('local-test-password'),
      role: 'admin',
    },
  })
  const cookie = await createSession(admin.id)

  const emptyPage = await getPublicEventBySlug('full-description-night')
  assert.equal(emptyPage?.longDescription ?? null, null)
  assert.equal(eventAboutText(emptyPage?.longDescription), null)

  const saved = await patchEvent(
    authed(`http://localhost/api/admin/events/${event.id}`, cookie, 'PATCH', {
      longDescription: `  ${fullDescription}  `,
    }),
    { params: Promise.resolve({ id: event.id }) },
  )
  assert.equal(saved.status, 200)
  assert.equal((await saved.json() as { longDescription: string }).longDescription, fullDescription)

  const again = await getEvent(
    authed(`http://localhost/api/admin/events/${event.id}`, cookie, 'GET'),
    { params: Promise.resolve({ id: event.id }) },
  )
  assert.equal((await again.json() as { longDescription: string }).longDescription, fullDescription)

  const published = await getPublicEventBySlug('full-description-night')
  assert.equal(published?.longDescription, fullDescription)
  assert.equal(eventAboutText(published?.longDescription), fullDescription)
  assert.match(published?.description ?? '', /Sample Artist/)

  const copied = await postDuplicate(
    authed(`http://localhost/api/admin/events/${event.id}/duplicate`, cookie, 'POST'),
    { params: Promise.resolve({ id: event.id }) },
  )
  assert.equal(copied.status, 201)
  assert.equal((await copied.json() as { longDescription: string }).longDescription, fullDescription)

  const cleared = await patchEvent(
    authed(`http://localhost/api/admin/events/${event.id}`, cookie, 'PATCH', {
      longDescription: '   \n  ',
    }),
    { params: Promise.resolve({ id: event.id }) },
  )
  assert.equal(cleared.status, 200)
  assert.equal((await cleared.json() as { longDescription: string | null }).longDescription, null)
  assert.equal(eventAboutText((await getPublicEventBySlug('full-description-night'))?.longDescription), null)
})

test('an empty full description hides the about section', () => {
  const heading = { title: 'Sample Night', meta: 'Wed, Sep 9, 2099 | Houston' }
  for (const value of [null, undefined, '', '   ', '\n\t  ']) {
    assert.equal(eventAboutText(value), null)
    assert.equal(renderToStaticMarkup(createElement(EventAbout, { ...heading, longDescription: value })), '')
  }

  const html = renderToStaticMarkup(createElement(EventAbout, { ...heading, longDescription: fullDescription }))
  assert.match(html, /Sample Night/)
  assert.match(html, /Wed, Sep 9, 2099 \| Houston/)
  assert.match(html, /font-bold/)
  assert.match(html, /data-testid="about-this-event"/)
  assert.match(html, /whitespace-pre-line/)
  assert.match(html, /line-clamp-6/)
  assert.match(html, /Doors at 9/)
  assert.match(html, /Ada — DJ/)
  assert.match(html, /https:\/\/lovenrnb.com\/e\/sample/)
  assert.match(html, /&lt;script&gt;/)
  assert.equal(html.includes('<script>'), false)
  assert.equal(html.includes('<a '), false)
})
