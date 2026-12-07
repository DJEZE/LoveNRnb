import './env'
import assert from 'node:assert/strict'
import crypto from 'node:crypto'
import { test } from 'node:test'
import { NextRequest } from 'next/server'
import { DELETE, GET, PATCH, POST } from '../../app/api/admin/promo-codes/route'
import { POST as validatePromo } from '../../app/api/tickets/promo-code/route'
import { POST as postQuote } from '../../app/api/tickets/quote/route'
import { createSession, hashPassword, SESSION_COOKIE } from '../../lib/admin/auth'
import { buyerFeeQuote } from '../../lib/tickets/buyer-fee'
import { getPrisma } from '../../lib/tickets/db'
import { promoStatus } from '../../lib/tickets/promo'
import { createTier, resetDb, serial } from './helpers'

function call(url: string, method: string, cookie?: string, body?: unknown) {
  const headers = new Headers()
  if (cookie) headers.set('cookie', `${SESSION_COOKIE}=${cookie}`)
  if (body !== undefined) headers.set('content-type', 'application/json')
  return new NextRequest(url, {
    method,
    headers,
    body: body === undefined ? undefined : JSON.stringify(body),
  })
}

async function adminCookie() {
  const prisma = getPrisma()
  await prisma.adminSession.deleteMany()
  await prisma.adminUser.deleteMany()
  const admin = await prisma.adminUser.create({
    data: {
      email: 'promo-admin@lovenrnb.com',
      passwordHash: await hashPassword('local-test-password'),
      role: 'admin',
    },
  })
  return createSession(admin.id)
}

test('promo status is off, then expired, then scheduled, then used up', () => {
  const now = new Date('2026-06-01T00:00:00.000Z')
  const base = {
    isActive: true,
    startsAt: null as Date | null,
    expiresAt: null as Date | null,
    maxUses: null as number | null,
    usedCount: 0,
  }
  assert.equal(promoStatus({ ...base, isActive: false, expiresAt: new Date('2020-01-01T00:00:00.000Z') }, now), 'off')
  assert.equal(promoStatus({ ...base, expiresAt: new Date('2026-05-31T00:00:00.000Z') }, now), 'expired')
  assert.equal(promoStatus({ ...base, expiresAt: now }, now), 'active')
  assert.equal(promoStatus({ ...base, startsAt: new Date('2026-07-01T00:00:00.000Z'), maxUses: 1, usedCount: 1 }, now), 'scheduled')
  assert.equal(promoStatus({ ...base, startsAt: now, maxUses: 1, usedCount: 1 }, now), 'used_up')
  assert.equal(promoStatus(base, now), 'active')
})

serial('promo code admin routes reject a missing or bad session', async () => {
  const bad = 'b'.repeat(64)
  const denied = await Promise.all([
    GET(call('http://localhost/api/admin/promo-codes?eventId=evt', 'GET')),
    POST(call('http://localhost/api/admin/promo-codes', 'POST', undefined, { eventId: 'evt', code: 'SAVE10', discountType: 'percent', discountValue: 10 })),
    PATCH(call('http://localhost/api/admin/promo-codes', 'PATCH', undefined, { id: 'promo', isActive: false })),
    DELETE(call('http://localhost/api/admin/promo-codes?id=promo', 'DELETE')),
    GET(call('http://localhost/api/admin/promo-codes?eventId=evt', 'GET', bad)),
    POST(call('http://localhost/api/admin/promo-codes', 'POST', bad, { eventId: 'evt', code: 'SAVE10', discountType: 'percent', discountValue: 10 })),
    PATCH(call('http://localhost/api/admin/promo-codes', 'PATCH', bad, { id: 'promo', isActive: false })),
    DELETE(call('http://localhost/api/admin/promo-codes?id=promo', 'DELETE', bad)),
  ])
  for (const res of denied) {
    assert.equal(res.status, 401)
    assert.equal(((await res.json()) as { error: string }).error, 'Unauthorized')
  }
})

serial('an admin can create, edit, turn off, and delete an unused promo code', async () => {
  await resetDb()
  const cookie = await adminCookie()
  const { event } = await createTier({ priceCents: 2000 })
  const other = await createTier({ priceCents: 2000, slug: 'other-promo-event' })

  const created = await POST(call('http://localhost/api/admin/promo-codes', 'POST', cookie, {
    eventId: event.id,
    code: ' summer10 ',
    discountType: 'percent',
    discountValue: 10,
    maxUses: 25,
  }))
  assert.equal(created.status, 201)
  const promo = await created.json() as { id: string; code: string; discountValue: number; isActive: boolean; maxUses: number }
  assert.equal(promo.code, 'SUMMER10')
  assert.equal(promo.discountValue, 10)
  assert.equal(promo.isActive, true)
  assert.equal(promo.maxUses, 25)

  const listed = await GET(call(`http://localhost/api/admin/promo-codes?eventId=${event.id}`, 'GET', cookie))
  assert.equal(listed.status, 200)
  const rows = await listed.json() as { code: string }[]
  assert.deepEqual(rows.map((row) => row.code), ['SUMMER10'])

  const otherList = await GET(call(`http://localhost/api/admin/promo-codes?eventId=${other.event.id}`, 'GET', cookie))
  assert.deepEqual(await otherList.json(), [])

  const duplicate = await POST(call('http://localhost/api/admin/promo-codes', 'POST', cookie, {
    eventId: event.id,
    code: 'summer10',
    discountType: 'percent',
    discountValue: 5,
  }))
  assert.equal(duplicate.status, 409)
  assert.equal(((await duplicate.json()) as { error: string }).error, 'That code already exists for this event.')

  const sameCodeOtherEvent = await POST(call('http://localhost/api/admin/promo-codes', 'POST', cookie, {
    eventId: other.event.id,
    code: 'summer10',
    discountType: 'fixed',
    discountValue: 500,
  }))
  assert.equal(sameCodeOtherEvent.status, 201)

  const badCode = await POST(call('http://localhost/api/admin/promo-codes', 'POST', cookie, {
    eventId: event.id,
    code: 'no spaces',
    discountType: 'percent',
    discountValue: 10,
  }))
  assert.equal(badCode.status, 400)

  for (const body of [
    { discountType: 'percent', discountValue: 0 },
    { discountType: 'percent', discountValue: 101 },
    { discountType: 'fixed', discountValue: 0 },
    { discountType: 'percent', discountValue: 10, startsAt: '2099-02-01T00:00:00.000Z', expiresAt: '2099-01-01T00:00:00.000Z' },
  ]) {
    const rejected = await POST(call('http://localhost/api/admin/promo-codes', 'POST', cookie, {
      eventId: event.id,
      code: 'VALID10',
      ...body,
    }))
    assert.equal(rejected.status, 400)
  }

  const edited = await PATCH(call('http://localhost/api/admin/promo-codes', 'PATCH', cookie, {
    id: promo.id,
    discountValue: 20,
    isActive: false,
  }))
  assert.equal(edited.status, 200)
  const editedBody = await edited.json() as { discountValue: number; isActive: boolean; code: string }
  assert.equal(editedBody.discountValue, 20)
  assert.equal(editedBody.isActive, false)
  assert.equal(editedBody.code, 'SUMMER10')

  const turnedOn = await PATCH(call('http://localhost/api/admin/promo-codes', 'PATCH', cookie, {
    id: promo.id,
    isActive: true,
  }))
  assert.equal(turnedOn.status, 200)
  const turnedOnBody = await turnedOn.json() as { isActive: boolean; discountValue: number }
  assert.equal(turnedOnBody.isActive, true)
  assert.equal(turnedOnBody.discountValue, 20)

  const removed = await DELETE(call(`http://localhost/api/admin/promo-codes?id=${promo.id}`, 'DELETE', cookie))
  assert.equal(removed.status, 200)
  assert.equal(((await removed.json()) as { deleted: boolean }).deleted, true)
  const afterDelete = await GET(call(`http://localhost/api/admin/promo-codes?eventId=${event.id}`, 'GET', cookie))
  assert.deepEqual(await afterDelete.json(), [])
})

serial('a used promo code is turned off instead of deleted', async () => {
  await resetDb()
  const cookie = await adminCookie()
  const prisma = getPrisma()
  const { event } = await createTier({ priceCents: 2000 })

  const counted = await prisma.promoCode.create({
    data: { eventId: event.id, code: 'USEDUP', discountType: 'percent', discountValue: 10, maxUses: 1, usedCount: 1 },
  })
  const countedDelete = await DELETE(call(`http://localhost/api/admin/promo-codes?id=${counted.id}`, 'DELETE', cookie))
  assert.equal(countedDelete.status, 200)
  assert.equal(((await countedDelete.json()) as { deactivated: boolean }).deactivated, true)
  const countedRow = await prisma.promoCode.findUnique({ where: { id: counted.id } })
  assert.equal(countedRow?.isActive, false)
  assert.equal(countedRow?.code, 'USEDUP')

  const ordered = await prisma.promoCode.create({
    data: { eventId: event.id, code: 'ONORDER', discountType: 'fixed', discountValue: 500, usedCount: 0 },
  })
  await prisma.order.create({
    data: {
      publicNumber: `RNB-PROMO-${crypto.randomUUID()}`,
      eventId: event.id,
      email: 'buyer@example.com',
      name: 'Buyer',
      status: 'paid',
      faceCents: 2000,
      buyerFeeCents: 0,
      totalCents: 2000,
      promoCodeId: ordered.id,
    },
  })
  const orderedDelete = await DELETE(call(`http://localhost/api/admin/promo-codes?id=${ordered.id}`, 'DELETE', cookie))
  assert.equal(orderedDelete.status, 200)
  assert.equal(((await orderedDelete.json()) as { deactivated: boolean }).deactivated, true)
  const orderedRow = await prisma.promoCode.findUnique({ where: { id: ordered.id } })
  assert.equal(orderedRow?.isActive, false)
})

serial('checkout accepts a live code and rejects an expired, inactive, or used-up code', async () => {
  await resetDb()
  const prisma = getPrisma()
  const { event } = await createTier({ priceCents: 2000 })
  const other = await createTier({ priceCents: 2000 })
  const past = new Date('2000-01-01T00:00:00.000Z')
  const future = new Date('2099-01-01T00:00:00.000Z')

  await prisma.promoCode.createMany({
    data: [
      { eventId: event.id, code: 'TENOFF', discountType: 'percent', discountValue: 10 },
      { eventId: event.id, code: 'FIVEBUCKS', discountType: 'fixed', discountValue: 500 },
      { eventId: event.id, code: 'HUGE', discountType: 'fixed', discountValue: 5000 },
      { eventId: event.id, code: 'OLD', discountType: 'percent', discountValue: 10, expiresAt: past },
      { eventId: event.id, code: 'LATER', discountType: 'percent', discountValue: 10, startsAt: future },
      { eventId: event.id, code: 'OFF', discountType: 'percent', discountValue: 10, isActive: false },
      { eventId: event.id, code: 'MAXED', discountType: 'percent', discountValue: 10, maxUses: 1, usedCount: 1 },
      { eventId: other.event.id, code: 'OTHER', discountType: 'percent', discountValue: 10 },
    ],
  })

  async function check(code: string, eventId = event.id, faceCents = 2000) {
    return validatePromo(call('http://localhost/api/tickets/promo-code', 'POST', undefined, { eventId, code, faceCents }))
  }

  const percent = await check('tenoff')
  assert.equal(percent.status, 200)
  const percentBody = await percent.json() as { promoCodeId: string; code: string; discountCents: number; discountType: string; discountValue: number }
  assert.equal(typeof percentBody.promoCodeId, 'string')
  assert.equal(percentBody.code, 'TENOFF')
  assert.equal(percentBody.discountType, 'percent')
  assert.equal(percentBody.discountValue, 10)
  assert.equal(percentBody.discountCents, 200)

  const fixed = await check('FIVEBUCKS')
  assert.equal(fixed.status, 200)
  assert.equal(((await fixed.json()) as { discountCents: number }).discountCents, 500)

  const capped = await check('HUGE')
  assert.equal(capped.status, 200)
  assert.equal(((await capped.json()) as { discountCents: number }).discountCents, 2000)

  const expired = await check('OLD')
  assert.equal(expired.status, 404)
  assert.equal(((await expired.json()) as { error: string }).error, 'That promo code is not valid for this event.')
  const later = await check('LATER')
  assert.equal(later.status, 404)
  assert.equal(((await later.json()) as { error: string }).error, 'That promo code is not valid for this event.')
  const inactive = await check('OFF')
  assert.equal(inactive.status, 404)
  assert.equal(((await inactive.json()) as { error: string }).error, 'That promo code is not valid for this event.')
  const maxed = await check('MAXED')
  assert.equal(maxed.status, 409)
  assert.equal(((await maxed.json()) as { error: string }).error, 'That promo code has reached its usage limit.')
  const wrongEvent = await check('TENOFF', other.event.id)
  assert.equal(wrongEvent.status, 404)
  assert.equal(((await wrongEvent.json()) as { error: string }).error, 'That promo code is not valid for this event.')
})

serial('a $20 GA quote with no promo code stays 2349 cents', async () => {
  await resetDb()
  const { event, tier } = await createTier({ priceCents: 2000, cap: 10, status: 'published', confirmation: 'founder_confirmed' })

  async function quote() {
    const res = await postQuote(new NextRequest('http://localhost/api/tickets/quote', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ items: [{ ticketTypeId: tier.id, quantity: 1 }] }),
    }))
    assert.equal(res.status, 200)
    return res.json() as Promise<{ subtotalCents: number; totalCents: number }>
  }

  const first = await quote()
  assert.equal(first.subtotalCents, 2000)
  assert.equal(first.totalCents, 2349)
  assert.equal(buyerFeeQuote(2000, 1).totalCents, 2349)

  await getPrisma().promoCode.create({
    data: { eventId: event.id, code: 'HALF', discountType: 'percent', discountValue: 50 },
  })
  const second = await quote()
  assert.equal(second.totalCents, 2349)
})
