import assert from 'node:assert/strict'
import crypto from 'node:crypto'
import { NextRequest } from 'next/server'
import { POST as postClerkWebhook } from '../../app/api/webhooks/clerk/route'
import { orderAccessWhere } from '../../lib/accounts/access'
import { confirmClaim, startClaim } from '../../lib/accounts/claim'
import type { ClerkProfile } from '../../lib/accounts/clerk-event'
import { anonymizeClerkUser, setMarketingPreferences, upsertClerkUser } from '../../lib/accounts/sync'
import { getPrisma } from '../../lib/tickets/db'
import { createTier, resetDb, serial } from './helpers'

const secretBytes = Buffer.from('clerk-webhook-db-secret')
const secret = `whsec_${secretBytes.toString('base64')}`

function profile(overrides: Partial<ClerkProfile> = {}): ClerkProfile {
  return {
    clerkUserId: 'user_ada1234567',
    firstName: 'Ada',
    lastName: 'Lovelace',
    phone: '+15125550100',
    primaryEmail: 'ada@example.com',
    primaryEmailVerified: true,
    ...overrides,
  }
}

async function paidOrder(email: string, publicNumber: string) {
  const { event } = await createTier()
  return getPrisma().order.create({
    data: {
      publicNumber,
      eventId: event.id,
      email,
      name: 'Guest',
      status: 'paid',
      faceCents: 2000,
      totalCents: 2349,
    },
  })
}

serial('upsert is idempotent and links a verified email only', async () => {
  await resetDb()
  await paidOrder('ada@example.com', 'LNR-ADA')
  await paidOrder('other@example.com', 'LNR-OTHER')
  const unverified = profile({ primaryEmailVerified: false })
  const first = await upsertClerkUser(unverified)
  const second = await upsertClerkUser(unverified)
  assert.equal(first, second)
  const unlinked = await getPrisma().order.findUniqueOrThrow({ where: { publicNumber: 'LNR-ADA' } })
  assert.equal(unlinked.clerkUserId, null)
  await upsertClerkUser(profile())
  const linked = await getPrisma().order.findUniqueOrThrow({ where: { publicNumber: 'LNR-ADA' } })
  const other = await getPrisma().order.findUniqueOrThrow({ where: { publicNumber: 'LNR-OTHER' } })
  assert.equal(linked.clerkUserId, 'user_ada1234567')
  assert.equal(linked.customerId, first)
  assert.equal(other.clerkUserId, null)
  const rows = await getPrisma().customer.findMany({ where: { clerkUserId: 'user_ada1234567' } })
  assert.equal(rows.length, 1)
  assert.ok(rows[0].referralCode)
  const again = await upsertClerkUser(profile({ firstName: 'Augusta' }))
  const saved = await getPrisma().customer.findUniqueOrThrow({ where: { id: again } })
  assert.equal(saved.referralCode, rows[0].referralCode)
  assert.equal(saved.name, 'Augusta Lovelace')
})

serial('new accounts stay opted in, and each marketing toggle can be turned off', async () => {
  await resetDb()
  const customerId = await upsertClerkUser(profile())
  const created = await getPrisma().customer.findUniqueOrThrow({ where: { id: customerId } })
  assert.equal(created.marketingEmail, true)
  assert.equal(created.marketingSms, true)
  assert.ok(created.marketingConsentAt)

  await setMarketingPreferences(customerId, { marketingSms: false })
  const smsOff = await getPrisma().customer.findUniqueOrThrow({ where: { id: customerId } })
  assert.equal(smsOff.marketingEmail, true)
  assert.equal(smsOff.marketingSms, false)
  assert.ok(smsOff.marketingConsentAt)

  await setMarketingPreferences(customerId, { marketingEmail: false })
  const emailOff = await getPrisma().customer.findUniqueOrThrow({ where: { id: customerId } })
  assert.equal(emailOff.marketingEmail, false)
  assert.equal(emailOff.marketingSms, false)
  assert.equal(emailOff.marketingConsentAt, null)
})

serial('user A cannot read user B orders through the account query', async () => {
  await resetDb()
  const { event } = await createTier()
  await getPrisma().order.create({
    data: {
      publicNumber: 'LNR-A',
      eventId: event.id,
      email: 'shared@example.com',
      name: 'A',
      status: 'paid',
      faceCents: 2000,
      totalCents: 2349,
      clerkUserId: 'user_aaaaaaaa',
    },
  })
  await getPrisma().order.create({
    data: {
      publicNumber: 'LNR-GUEST',
      eventId: event.id,
      email: 'shared@example.com',
      name: 'Guest',
      status: 'paid',
      faceCents: 2000,
      totalCents: 2349,
    },
  })
  const seen = await getPrisma().order.findMany({
    where: orderAccessWhere({ clerkUserId: 'user_bbbbbbbb', customerId: 'cus_b' }),
    select: { publicNumber: true },
  })
  const seenByA = await getPrisma().order.findMany({
    where: orderAccessWhere({ clerkUserId: 'user_aaaaaaaa', customerId: null }),
    select: { publicNumber: true },
  })
  assert.deepEqual(seen, [])
  assert.deepEqual(seenByA.map((order) => order.publicNumber), ['LNR-A'])
})

serial('claim attaches a verified email and otherwise requires the emailed code', async () => {
  await resetDb()
  await paidOrder('ada@example.com', 'LNR-CLAIM')
  const sends: string[] = []
  const verified = await startClaim({
    profile: profile(),
    orderNumber: 'LNR-CLAIM',
    send: async (message) => {
      sends.push(message.text)
      return 'sent'
    },
  })
  assert.equal(verified.ok && verified.status, 'attached')
  assert.equal(sends.length, 0)
  const attached = await getPrisma().order.findUniqueOrThrow({ where: { publicNumber: 'LNR-CLAIM' } })
  assert.equal(attached.clerkUserId, 'user_ada1234567')

  await paidOrder('guest@example.com', 'LNR-CODE')
  let code = ''
  const started = await startClaim({
    profile: profile({ primaryEmail: 'ada@example.com' }),
    orderNumber: 'LNR-CODE',
    send: async (message) => {
      code = message.text.match(/\b(\d{6})\b/)?.[1] ?? ''
      assert.doesNotMatch(message.text, /unsubscribe|sale|list/i)
      return 'sent'
    },
  })
  assert.equal(started.ok && started.status, 'code_sent')
  const wrong = await confirmClaim({
    profile: profile(),
    orderNumber: 'LNR-CODE',
    code: '000000',
  })
  assert.equal(wrong.ok, false)
  const confirmed = await confirmClaim({
    profile: profile(),
    orderNumber: 'LNR-CODE',
    code,
  })
  assert.equal(confirmed.ok && confirmed.status, 'confirmed')
  const claimed = await getPrisma().order.findUniqueOrThrow({ where: { publicNumber: 'LNR-CODE' } })
  assert.equal(claimed.clerkUserId, 'user_ada1234567')
  const replay = await confirmClaim({ profile: profile(), orderNumber: 'LNR-CODE', code })
  assert.equal(replay.ok && replay.status, 'already_yours')
})

serial('a deleted clerk user keeps the order and a replay does not recreate the profile', async () => {
  await resetDb()
  const order = await paidOrder('ada@example.com', 'LNR-KEEP')
  const customerId = await upsertClerkUser(profile())
  await getPrisma().order.update({
    where: { id: order.id },
    data: { clerkUserId: 'user_ada1234567', customerId },
  })
  await anonymizeClerkUser('user_ada1234567')
  const kept = await getPrisma().order.findUniqueOrThrow({ where: { id: order.id } })
  const account = await getPrisma().customer.findUniqueOrThrow({ where: { id: customerId } })
  assert.equal(kept.status, 'paid')
  assert.ok(account.deletedAt)
  assert.match(account.email, /@accounts\.invalid$/)
  const revived = await upsertClerkUser(profile())
  const stillDeleted = await getPrisma().customer.findUniqueOrThrow({ where: { id: revived } })
  assert.ok(stillDeleted.deletedAt)
})

serial('clerk webhook delivery is idempotent', async () => {
  await resetDb()
  process.env.CLERK_WEBHOOK_SIGNING_SECRET = secret
  const body = JSON.stringify({
    type: 'user.created',
    data: {
      id: 'user_webhook1',
      first_name: 'Grace',
      last_name: 'Hopper',
      primary_email_address_id: 'idn_1',
      email_addresses: [{ id: 'idn_1', email_address: 'grace@example.com', verification: { status: 'verified' } }],
    },
  })
  const timestamp = String(Math.floor(Date.now() / 1000))
  const id = 'msg_webhook_once'
  const signature = crypto.createHmac('sha256', secretBytes).update(`${id}.${timestamp}.${body}`).digest('base64')
  const request = () => new NextRequest('http://127.0.0.1:3000/api/webhooks/clerk', {
    method: 'POST',
    body,
    headers: {
      'svix-id': id,
      'svix-timestamp': timestamp,
      'svix-signature': `v1,${signature}`,
    },
  })
  const first = await postClerkWebhook(request())
  const second = await postClerkWebhook(request())
  assert.equal(first.status, 200)
  assert.equal(second.status, 200)
  const secondBody = await second.json() as { duplicate: boolean }
  assert.equal(secondBody.duplicate, true)
  const rows = await getPrisma().customer.findMany({ where: { clerkUserId: 'user_webhook1' } })
  assert.equal(rows.length, 1)
})

serial('customer value view reports the loyalty tier', async () => {
  await resetDb()
  const customerId = await upsertClerkUser(profile({ clerkUserId: 'user_value1234', primaryEmail: 'value@example.com' }))
  const order = await paidOrder('value@example.com', 'LNR-VALUE')
  await getPrisma().order.update({
    where: { id: order.id },
    data: { customerId, clerkUserId: 'user_value1234', totalCents: 10_000, status: 'paid' },
  })
  const rows = await getPrisma().$queryRaw<{ loyalty_tier: string; lifetime_value_cents: number }[]>`
    SELECT loyalty_tier, lifetime_value_cents
    FROM customer_value
    WHERE customer_id = ${customerId}
  `
  assert.equal(rows[0].lifetime_value_cents, 10_000)
  assert.equal(rows[0].loyalty_tier, 'loyal')
})
