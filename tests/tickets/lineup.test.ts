import './env'
import assert from 'node:assert/strict'
import test from 'node:test'
import { NextRequest } from 'next/server'
import { POST as postDuplicate } from '../../app/api/admin/events/[id]/duplicate/route'
import { createSession, hashPassword, SESSION_COOKIE } from '../../lib/admin/auth'
import { getPrisma } from '../../lib/tickets/db'
import { getPublicEventBySlug } from '../../lib/tickets/catalog'
import { orderedPerformerIds, parsePerformerLink, publicLineup } from '../../lib/tickets/performers'
import { createTier, resetDb, serial } from './helpers'

test('performer links allow only http and https', () => {
  const blank = parsePerformerLink('')
  assert.equal(blank.ok, true)
  if (blank.ok) assert.equal(blank.linkUrl, null)
  assert.equal(parsePerformerLink('https://example.com/dj').ok, true)
  assert.equal(parsePerformerLink('http://example.com').ok, true)
  assert.equal(parsePerformerLink('javascript:alert(1)').ok, false)
  assert.equal(parsePerformerLink('data:text/html,hi').ok, false)
  assert.equal(parsePerformerLink('ftp://example.com').ok, false)
})

test('lineup order is the admin order, and a public page with nobody has no row', () => {
  const order = orderedPerformerIds(['a', 'b', 'c'], ['c', 'a', 'b'])
  assert.deepEqual(order, [
    { id: 'c', sortOrder: 0 },
    { id: 'a', sortOrder: 1 },
    { id: 'b', sortOrder: 2 },
  ])
  assert.equal(orderedPerformerIds(['a'], ['a', 'b']), null)
  const lineup = publicLineup([
    { id: 'b', name: 'Bea', role: 'Host', photoUrl: null, linkUrl: 'https://example.com/bea', sortOrder: 1 },
    { id: 'a', name: 'Ada', role: 'DJ', photoUrl: null, linkUrl: null, sortOrder: 0 },
  ])
  assert.deepEqual(lineup.map((person) => person.name), ['Ada', 'Bea'])
  assert.equal(lineup[0].linkUrl, null)
  assert.equal(lineup[1].linkUrl, 'https://example.com/bea')
  assert.deepEqual(publicLineup([]), [])
})

serial('the public event returns the lineup in order, and a copy keeps it', async () => {
  await resetDb()
  const { event } = await createTier({ slug: 'lineup-night' })
  const prisma = getPrisma()
  await prisma.eventPerformer.createMany({
    data: [
      { eventId: event.id, name: 'Bea', role: 'Host', sortOrder: 1, linkUrl: 'https://example.com/bea' },
      { eventId: event.id, name: 'Ada', role: 'DJ', sortOrder: 0 },
    ],
  })
  const listed = await getPublicEventBySlug('lineup-night')
  assert.deepEqual(listed?.lineup.map((person) => `${person.name}:${person.role}`), ['Ada:DJ', 'Bea:Host'])
  const empty = await createTier({ slug: 'no-lineup' })
  assert.deepEqual((await getPublicEventBySlug('no-lineup'))?.lineup, [])

  const admin = await prisma.adminUser.create({
    data: { email: 'lineup@lovenrnb.test', passwordHash: await hashPassword('local-test-password'), role: 'admin' },
  })
  const cookie = await createSession(admin.id)
  const copied = await postDuplicate(
    new NextRequest(`http://localhost/api/admin/events/${event.id}/duplicate`, {
      method: 'POST',
      headers: { cookie: `${SESSION_COOKIE}=${cookie}` },
    }),
    { params: Promise.resolve({ id: event.id }) },
  )
  assert.equal(copied.status, 201)
  const copy = await copied.json() as { id: string }
  const performers = await prisma.eventPerformer.findMany({ where: { eventId: copy.id }, orderBy: { sortOrder: 'asc' } })
  assert.deepEqual(performers.map((person) => person.name), ['Ada', 'Bea'])
  assert.equal(performers[1].linkUrl, 'https://example.com/bea')
  assert.equal(empty.event.id.length > 0, true)
})
