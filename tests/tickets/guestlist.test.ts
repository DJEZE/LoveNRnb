import './env'
import assert from 'node:assert/strict'
import test from 'node:test'
import { readFileSync } from 'node:fs'
import { NextRequest } from 'next/server'
import { PATCH as patchEvent } from '../../app/api/admin/events/[id]/route'
import { POST as postDuplicate } from '../../app/api/admin/events/[id]/duplicate/route'
import { GET as getGuestlist } from '../../app/api/events/[slug]/guestlist/route'
import { clerkImageUrl } from '../../lib/accounts/clerk-event'
import { setShowOnGuestlist } from '../../lib/accounts/sync'
import { createSession, hashPassword, SESSION_COOKIE } from '../../lib/admin/auth'
import { TABLE_GUESTS } from '../../lib/tickets/bundle'
import {
  GUESTLIST_PAGE,
  buildGuestlist,
  guestlistDisplayCount,
  guestsOnTicket,
  loadPublicGuestlist,
  publicGuestName,
  publicGuestlistBody,
} from '../../lib/tickets/guestlist'
import { getPrisma } from '../../lib/tickets/db'
import { newPublicNumber } from '../../lib/tickets/public-number'
import { createTier, resetDb, serial } from './helpers'

test('guestlist counts floor at ten and a table is six guests', () => {
  assert.equal(guestlistDisplayCount(0), '0')
  assert.equal(guestlistDisplayCount(9), '9')
  assert.equal(guestlistDisplayCount(10), '10+')
  assert.equal(guestlistDisplayCount(19), '10+')
  assert.equal(guestlistDisplayCount(589), '580+')
  assert.equal(guestlistDisplayCount(100), '100+')
  assert.equal(guestsOnTicket(false), 1)
  assert.equal(guestsOnTicket(true), TABLE_GUESTS)
  assert.equal(TABLE_GUESTS, 6)
})

test('public names are first name and last initial', () => {
  assert.equal(publicGuestName('Ada Lovelace'), 'Ada L.')
  assert.equal(publicGuestName('Madonna'), 'Madonna')
  assert.equal(publicGuestName('Mary Jane Watson'), 'Mary W.')
  assert.equal(publicGuestName('José Álvarez'), 'José Á.')
  assert.equal(publicGuestName('ada@example.com'), null)
  assert.equal(publicGuestName('Ada ada@example.com'), null)
  assert.equal(publicGuestName('   '), null)
})

test('a default clerk avatar is not stored as a guestlist photo', () => {
  assert.equal(clerkImageUrl({ hasImage: false, imageUrl: 'https://img.clerk.com/default' }), null)
  assert.equal(clerkImageUrl({ hasImage: true, imageUrl: 'https://img.clerk.com/ada.png' }), 'https://img.clerk.com/ada.png')
  assert.equal(clerkImageUrl({ imageUrl: 'http://cdn.example.com/a.jpg', hasImage: true }), null)
  assert.equal(clerkImageUrl({}), undefined)
})

test('the manual guestlist sql only adds columns', () => {
  const sql = readFileSync('prisma/migrations/manual_guestlist.sql', 'utf8')
  assert.match(sql, /ALTER TABLE events ADD COLUMN IF NOT EXISTS show_guestlist BOOLEAN DEFAULT true NOT NULL/i)
  assert.match(sql, /ALTER TABLE customers ADD COLUMN IF NOT EXISTS show_on_guestlist BOOLEAN DEFAULT true NOT NULL/i)
  assert.match(sql, /ALTER TABLE customers ADD COLUMN IF NOT EXISTS image_url TEXT/i)
  assert.doesNotMatch(sql, /\b(DROP|DELETE|TRUNCATE|UPDATE)\b/i)
})

test('the event page and account page expose the guestlist switches', () => {
  const page = readFileSync('components/event/PublicEventPage.tsx', 'utf8')
  const admin = readFileSync('app/admin/events/[id]/page.tsx', 'utf8')
  const profile = readFileSync('components/account/ProfileForm.tsx', 'utf8')
  assert.match(page, /draftPreview \|\| !guestlist \|\| guestlist\.count < 1/)
  assert.match(admin, /Show guestlist on event page/)
  assert.match(admin, /showGuestlist/)
  assert.match(profile, /Show me on event guestlists/)
  assert.match(profile, /showOnGuestlist/)
})

test('opted-out fans and guests without a linked account stay out of the built list', () => {
  const ticket = (email: string, customerId: string | null, isTable = false) => ({
    ownerEmail: email,
    ticketType: { isTable },
    order: { email, customerId, clerkUserId: customerId ? `user_${customerId}` : null },
  })
  const list = buildGuestlist(
    [
      ticket('ada@example.com', 'ada'),
      ticket('ada@example.com', 'ada'),
      ticket('bea@example.com', 'bea'),
      ticket('cam@example.com', null),
      ticket('dee@example.com', 'dee', true),
      { ownerEmail: 'recipient@example.com', ticketType: { isTable: false }, order: { email: 'lee@example.com', customerId: 'lee', clerkUserId: 'user_lee' } },
    ],
    [
      { id: 'ada', name: 'Ada Lovelace', imageUrl: 'https://cdn.example.com/ada.jpg', showOnGuestlist: true, clerkUserId: 'user_ada' },
      { id: 'bea', name: 'Bea Santos', imageUrl: null, showOnGuestlist: false, clerkUserId: 'user_bea' },
      { id: 'dee', name: 'Dee Example', imageUrl: 'http://cdn.example.com/dee.jpg', showOnGuestlist: true, clerkUserId: 'user_dee' },
      { id: 'lee', name: 'Lee Tran', imageUrl: null, showOnGuestlist: true, clerkUserId: 'user_lee' },
    ],
    0,
  )
  assert.equal(list.count, 1 + 1 + 1 + 1 + TABLE_GUESTS + 1)
  assert.equal(list.displayCount, '10+')
  assert.deepEqual(list.people.map((person) => person.name), ['Ada L.', 'Dee E.'])
  assert.equal(list.people[0].imageUrl, 'https://cdn.example.com/ada.jpg')
  assert.equal(list.people[1].imageUrl, null)
  const body = publicGuestlistBody(list)
  assert.deepEqual(Object.keys(body).sort(), ['count', 'displayCount', 'people'])
  const json = JSON.stringify(body)
  for (const secret of ['ada@example.com', 'bea@example.com', 'cam@example.com', 'user_ada', 'user_bea', 'user_lee', 'http://']) {
    assert.equal(json.includes(secret), false, secret)
  }
})

async function applyGuestlistSql() {
  const raw = readFileSync('prisma/migrations/manual_guestlist.sql', 'utf8')
  const statements = raw
    .split('\n')
    .filter((line) => !line.trim().startsWith('--'))
    .join('\n')
    .split(';')
    .map((statement) => statement.trim())
    .filter(Boolean)
  for (const statement of statements) {
    await getPrisma().$executeRawUnsafe(statement)
  }
}

async function fan(input: {
  email: string
  name: string
  clerkUserId: string
  show?: boolean
  imageUrl?: string | null
}) {
  return getPrisma().customer.create({
    data: {
      email: input.email,
      name: input.name,
      phone: '+15125550199',
      clerkUserId: input.clerkUserId,
      showOnGuestlist: input.show ?? true,
      imageUrl: input.imageUrl,
      emailVerified: true,
    },
  })
}

async function going(input: {
  eventId: string
  tierId: string
  email: string
  name: string
  ticketStatus?: 'issued' | 'checked_in' | 'void' | 'refunded'
  orderStatus?: 'paid' | 'partially_refunded' | 'refunded' | 'cancelled' | 'pending'
  totalCents?: number
  customerId?: string | null
  clerkUserId?: string | null
  ownerEmail?: string
}) {
  const prisma = getPrisma()
  const total = input.totalCents ?? 2000
  const order = await prisma.order.create({
    data: {
      publicNumber: newPublicNumber(true),
      eventId: input.eventId,
      email: input.email,
      name: input.name,
      phone: '+15125550100',
      status: input.orderStatus ?? 'paid',
      faceCents: total,
      totalCents: total,
      customerId: input.customerId ?? null,
      clerkUserId: input.clerkUserId ?? null,
    },
  })
  const item = await prisma.orderItem.create({
    data: {
      orderId: order.id,
      ticketTypeId: input.tierId,
      quantity: 1,
      admits: 1,
      unitPriceCents: total,
      lineTotalCents: total,
    },
  })
  const ticket = await prisma.ticket.create({
    data: {
      eventId: input.eventId,
      orderId: order.id,
      orderItemId: item.id,
      ticketTypeId: input.tierId,
      ownerEmail: input.ownerEmail ?? input.email,
      ownerName: input.name,
      status: input.ticketStatus ?? 'issued',
      tokenVersion: 1,
    },
  })
  return { order, ticket }
}

function assertNoSecrets(payload: unknown, secrets: string[]) {
  const json = JSON.stringify(payload)
  assert.doesNotMatch(json, /@/)
  assert.doesNotMatch(json, /phone/i)
  assert.doesNotMatch(json, /user_/)
  assert.doesNotMatch(json, /SAMPLE-/)
  assert.doesNotMatch(json, /LNR-/)
  for (const secret of secrets) assert.equal(json.includes(secret), false, secret)
  if (payload && typeof payload === 'object' && 'people' in payload && Array.isArray(payload.people)) {
    for (const person of payload.people) {
      assert.deepEqual(Object.keys(person as object).sort(), ['imageUrl', 'name'])
    }
  }
}

serial('count skips refunded, void, and cancelled tickets, and the public payload has no contact fields', async () => {
  await applyGuestlistSql()
  await resetDb()
  const { event, tier } = await createTier({ slug: 'guestlist-night' })
  assert.equal(event.showGuestlist, true)
  const prisma = getPrisma()
  const table = await prisma.ticketType.create({
    data: {
      eventId: event.id,
      name: 'VIP Table',
      kind: 'vip',
      priceCents: 15000,
      inventoryCap: 4,
      admits: 1,
      isTable: true,
      maxPerOrder: 2,
      minPerOrder: 1,
    },
  })
  const ada = await fan({ email: 'ada@example.com', name: 'Ada Lovelace', clerkUserId: 'user_ada1234567', imageUrl: 'https://cdn.example.com/ada.jpg' })
  const bea = await fan({ email: 'bea@example.com', name: 'Bea Santos', clerkUserId: 'user_bea1234567', show: false, imageUrl: 'https://cdn.example.com/bea.jpg' })
  const dee = await fan({ email: 'dee@example.com', name: 'Dee Example', clerkUserId: 'user_dee1234567', imageUrl: 'http://cdn.example.com/dee.jpg' })
  const hal = await fan({ email: 'hal@example.com', name: 'Hal Hopper', clerkUserId: 'user_hal1234567' })
  const ivy = await fan({ email: 'ivy@example.com', name: 'Ivy Ives', clerkUserId: 'user_ivy1234567', imageUrl: 'https://user:pass@cdn.example.com/ivy.jpg' })
  const jo = await fan({ email: 'jo@example.com', name: 'Jo Jones', clerkUserId: 'user_jo1234567' })
  const eve = await fan({ email: 'eve@example.com', name: 'Eve Evans', clerkUserId: 'user_eve1234567' })
  const fay = await fan({ email: 'fay@example.com', name: 'Fay Flores', clerkUserId: 'user_fay1234567' })
  const gus = await fan({ email: 'gus@example.com', name: 'Gus Green', clerkUserId: 'user_gus1234567' })
  const kim = await fan({ email: 'kim@example.com', name: 'Kim Khan', clerkUserId: 'user_kim1234567' })
  const lee = await fan({ email: 'lee@example.com', name: 'Lee Tran', clerkUserId: 'user_lee1234567' })

  const secrets: string[] = []
  async function keep(row: { order: { id: string; publicNumber: string; email: string }; ticket: { id: string } }) {
    secrets.push(row.order.id, row.order.publicNumber, row.order.email, row.ticket.id)
  }
  await keep(await going({ eventId: event.id, tierId: tier.id, email: ada.email, name: ada.name, customerId: ada.id, clerkUserId: ada.clerkUserId }))
  await keep(await going({ eventId: event.id, tierId: tier.id, email: ada.email, name: ada.name, customerId: ada.id, clerkUserId: ada.clerkUserId }))
  await keep(await going({ eventId: event.id, tierId: tier.id, email: bea.email, name: bea.name, customerId: bea.id, clerkUserId: bea.clerkUserId }))
  await keep(await going({ eventId: event.id, tierId: tier.id, email: 'cam@example.com', name: 'Cam Guest' }))
  await keep(await going({ eventId: event.id, tierId: table.id, email: dee.email, name: dee.name, customerId: dee.id, clerkUserId: dee.clerkUserId }))
  await keep(await going({ eventId: event.id, tierId: tier.id, email: eve.email, name: eve.name, customerId: eve.id, clerkUserId: eve.clerkUserId, ticketStatus: 'refunded' }))
  await keep(await going({ eventId: event.id, tierId: tier.id, email: fay.email, name: fay.name, customerId: fay.id, clerkUserId: fay.clerkUserId, ticketStatus: 'void' }))
  await keep(await going({ eventId: event.id, tierId: tier.id, email: gus.email, name: gus.name, customerId: gus.id, clerkUserId: gus.clerkUserId, orderStatus: 'cancelled' }))
  await keep(await going({ eventId: event.id, tierId: tier.id, email: hal.email, name: hal.name, customerId: hal.id, clerkUserId: hal.clerkUserId, ticketStatus: 'checked_in' }))
  await keep(await going({ eventId: event.id, tierId: tier.id, email: ivy.email, name: ivy.name, customerId: ivy.id, clerkUserId: ivy.clerkUserId, totalCents: 0 }))
  await keep(await going({ eventId: event.id, tierId: tier.id, email: jo.email, name: jo.name, customerId: jo.id, clerkUserId: jo.clerkUserId, orderStatus: 'partially_refunded' }))
  await keep(await going({ eventId: event.id, tierId: tier.id, email: kim.email, name: kim.name, customerId: kim.id, clerkUserId: kim.clerkUserId, orderStatus: 'refunded' }))
  await keep(await going({
    eventId: event.id,
    tierId: tier.id,
    email: lee.email,
    name: lee.name,
    customerId: lee.id,
    clerkUserId: lee.clerkUserId,
    ownerEmail: 'recipient@example.com',
  }))
  secrets.push('recipient@example.com', '+15125550100', '+15125550199', ada.id, bea.id, 'user_ada1234567', 'http://cdn.example.com/dee.jpg')

  const list = await loadPublicGuestlist(event.slug)
  assert.ok(list)
  assert.equal(list.count, 14)
  assert.equal(list.displayCount, '10+')
  assert.deepEqual(list.people.map((person) => person.name), ['Ada L.', 'Dee E.', 'Hal H.', 'Ivy I.', 'Jo J.'])
  assert.equal(list.people.find((person) => person.name === 'Ada L.')?.imageUrl, 'https://cdn.example.com/ada.jpg')
  assert.equal(list.people.find((person) => person.name === 'Dee E.')?.imageUrl, null)
  assert.equal(list.people.find((person) => person.name === 'Ivy I.')?.imageUrl, null)
  assert.equal(list.more, 0)
  const body = publicGuestlistBody(list)
  assertNoSecrets(body, secrets)

  const response = await getGuestlist(
    new NextRequest(`http://127.0.0.1:3000/api/events/${event.slug}/guestlist`),
    { params: Promise.resolve({ slug: event.slug }) },
  )
  assert.equal(response.status, 200)
  const payload = await response.json() as { count: number; displayCount: string; people: { name: string; imageUrl: string | null }[] }
  assert.deepEqual(Object.keys(payload).sort(), ['count', 'displayCount', 'people'])
  assert.equal(payload.count, 14)
  assert.equal(payload.displayCount, '10+')
  assertNoSecrets(payload, secrets)

  await setShowOnGuestlist(ada.id, false)
  const optedOut = await loadPublicGuestlist(event.slug)
  assert.ok(optedOut)
  assert.equal(optedOut.count, 14)
  assert.equal(optedOut.people.some((person) => person.name === 'Ada L.'), false)

  await prisma.event.update({ where: { id: event.id }, data: { showGuestlist: false } })
  assert.equal(await loadPublicGuestlist(event.slug), null)
  const hidden = await getGuestlist(
    new NextRequest(`http://127.0.0.1:3000/api/events/${event.slug}/guestlist`),
    { params: Promise.resolve({ slug: event.slug }) },
  )
  assert.equal(hidden.status, 404)
  const hiddenText = await hidden.text()
  assert.equal(hiddenText, 'null')
  assert.equal(hiddenText.includes('ada@example.com'), false)
  assert.equal(hiddenText.includes('+15125550100'), false)

  await prisma.event.update({ where: { id: event.id }, data: { status: 'draft', showGuestlist: true } })
  assert.equal(await loadPublicGuestlist(event.slug), null)
})

serial('the public list pages names and a hidden event stays hidden after the admin switch', async () => {
  await applyGuestlistSql()
  await resetDb()
  const { event, tier } = await createTier({ slug: 'guestlist-pages' })
  for (let index = 0; index < GUESTLIST_PAGE + 1; index += 1) {
    const person = await fan({
      email: `fan${index}@example.com`,
      name: `Fan${String(index).padStart(2, '0')} Person`,
      clerkUserId: `user_fan${index}xxxx`,
    })
    await going({
      eventId: event.id,
      tierId: tier.id,
      email: person.email,
      name: person.name,
      customerId: person.id,
      clerkUserId: person.clerkUserId,
    })
  }
  const first = await loadPublicGuestlist(event.slug, 0)
  assert.ok(first)
  assert.equal(first.count, GUESTLIST_PAGE + 1)
  assert.equal(first.people.length, GUESTLIST_PAGE)
  assert.equal(first.more, 1)
  const second = await loadPublicGuestlist(event.slug, GUESTLIST_PAGE)
  assert.ok(second)
  assert.equal(second.people.length, 1)
  assert.equal(second.more, 0)
  assert.equal(second.count, GUESTLIST_PAGE + 1)
  const page = await getGuestlist(
    new NextRequest(`http://127.0.0.1:3000/api/events/${event.slug}/guestlist?offset=${GUESTLIST_PAGE}`),
    { params: Promise.resolve({ slug: event.slug }) },
  )
  const payload = await page.json() as { people: { name: string }[] }
  assert.equal(payload.people.length, 1)
  assert.deepEqual(Object.keys(payload).sort(), ['count', 'displayCount', 'people'])
  assert.equal(JSON.stringify(payload).includes('@'), false)

  const prisma = getPrisma()
  await prisma.adminSession.deleteMany({ where: { adminUser: { email: 'guestlist@lovenrnb.test' } } })
  await prisma.adminUser.deleteMany({ where: { email: 'guestlist@lovenrnb.test' } })
  const admin = await prisma.adminUser.create({
    data: { email: 'guestlist@lovenrnb.test', passwordHash: await hashPassword('local-test-password'), role: 'admin' },
  })
  const cookie = await createSession(admin.id)
  const denied = await patchEvent(
    new NextRequest(`http://127.0.0.1:3000/api/admin/events/${event.id}`, {
      method: 'PATCH',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ showGuestlist: false }),
    }),
    { params: Promise.resolve({ id: event.id }) },
  )
  assert.equal(denied.status, 401)
  assert.equal((await prisma.event.findUniqueOrThrow({ where: { id: event.id } })).showGuestlist, true)

  const bad = await patchEvent(
    new NextRequest(`http://127.0.0.1:3000/api/admin/events/${event.id}`, {
      method: 'PATCH',
      headers: { 'content-type': 'application/json', cookie: `${SESSION_COOKIE}=${cookie}` },
      body: JSON.stringify({ showGuestlist: 'no' }),
    }),
    { params: Promise.resolve({ id: event.id }) },
  )
  assert.equal(bad.status, 400)

  const saved = await patchEvent(
    new NextRequest(`http://127.0.0.1:3000/api/admin/events/${event.id}`, {
      method: 'PATCH',
      headers: { 'content-type': 'application/json', cookie: `${SESSION_COOKIE}=${cookie}` },
      body: JSON.stringify({ showGuestlist: false }),
    }),
    { params: Promise.resolve({ id: event.id }) },
  )
  assert.equal(saved.status, 200)
  assert.equal((await saved.json() as { showGuestlist: boolean }).showGuestlist, false)
  assert.equal(await loadPublicGuestlist(event.slug), null)

  const copy = await postDuplicate(
    new NextRequest(`http://127.0.0.1:3000/api/admin/events/${event.id}/duplicate`, {
      method: 'POST',
      headers: { cookie: `${SESSION_COOKIE}=${cookie}` },
    }),
    { params: Promise.resolve({ id: event.id }) },
  )
  assert.equal(copy.status, 201)
  const duplicated = await copy.json() as { id: string; showGuestlist: boolean; status: string }
  assert.equal(duplicated.showGuestlist, false)
  assert.equal(duplicated.status, 'draft')

  await prisma.adminSession.deleteMany({ where: { adminUserId: admin.id } })
  await prisma.adminUser.deleteMany({ where: { id: admin.id } })
})
