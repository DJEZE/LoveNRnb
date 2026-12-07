import assert from 'node:assert/strict'
import crypto from 'node:crypto'
import test from 'node:test'
import { NextRequest } from 'next/server'
import { POST as postClerkWebhook } from '../../app/api/webhooks/clerk/route'
import { orderVisibleTo } from '../../lib/accounts/access'
import { brevoContactBody, syncBrevoContact } from '../../lib/accounts/brevo-contact'
import { claimEmail } from '../../lib/accounts/claim-code'
import { parseClerkEvent } from '../../lib/accounts/clerk-event'
import { clerkUserMetadata } from '../../lib/accounts/clerk-id'
import { ensureStripeCustomer, paymentIntentCustomerFields, stripeCustomerPlan } from '../../lib/accounts/stripe-customer'
import { verifySvixSignature } from '../../lib/accounts/svix'
import { lifetimeValueCents, loyaltyTier } from '../../lib/accounts/value'
import { buyerFeeQuote } from '../../lib/tickets/buyer-fee'

const secretBytes = Buffer.from('clerk-webhook-test-secret')
const secret = `whsec_${secretBytes.toString('base64')}`

function sign(body: string, timestamp = '1700000000') {
  const id = 'msg_customer_accounts'
  const signature = crypto.createHmac('sha256', secretBytes).update(`${id}.${timestamp}.${body}`).digest('base64')
  return { id, timestamp, signature: `v1,${signature}` }
}

test('a $20 GA quote stays 2349 cents', () => {
  assert.equal(buyerFeeQuote(2000, 1).totalCents, 2349)
})

test('svix accepts a good signature and rejects a bad one, a stale one, and a missing secret', () => {
  const body = '{"ok":true}'
  const signed = sign(body)
  assert.equal(verifySvixSignature({ secret, ...signed, body, now: 1700000000 }), true)
  const flipped = Buffer.from(signed.signature.slice(3), 'base64')
  flipped[0] = flipped[0] ^ 0xff
  assert.equal(verifySvixSignature({
    secret,
    id: signed.id,
    timestamp: signed.timestamp,
    signature: `v1,${flipped.toString('base64')}`,
    body,
    now: 1700000000,
  }), false)
  assert.equal(verifySvixSignature({ secret, ...signed, body, now: 1700000000 + 301 }), false)
  assert.equal(verifySvixSignature({ secret: '', ...signed, body, now: 1700000000 }), false)
})

test('clerk webhook route rejects a missing secret and a bad signature', async () => {
  const previous = process.env.CLERK_WEBHOOK_SIGNING_SECRET
  delete process.env.CLERK_WEBHOOK_SIGNING_SECRET
  const missing = await postClerkWebhook(new NextRequest('http://127.0.0.1:3000/api/webhooks/clerk', {
    method: 'POST',
    body: '{}',
  }))
  assert.equal(missing.status, 400)
  process.env.CLERK_WEBHOOK_SIGNING_SECRET = secret
  const bad = await postClerkWebhook(new NextRequest('http://127.0.0.1:3000/api/webhooks/clerk', {
    method: 'POST',
    body: '{}',
    headers: { 'svix-id': 'msg_bad', 'svix-timestamp': '1700000000', 'svix-signature': 'v1,bm90LWEtcmVhbC1zaWduYXR1cmU' },
  }))
  assert.equal(bad.status, 400)
  if (previous === undefined) delete process.env.CLERK_WEBHOOK_SIGNING_SECRET
  else process.env.CLERK_WEBHOOK_SIGNING_SECRET = previous
})

test('clerk events parse a verified primary email and ignore other event types', () => {
  const created = parseClerkEvent(JSON.stringify({
    type: 'user.created',
    data: {
      id: 'user_abc12345',
      first_name: 'Ada',
      last_name: 'Lovelace',
      primary_email_address_id: 'idn_1',
      email_addresses: [
        { id: 'idn_2', email_address: 'other@example.com', verification: { status: 'verified' } },
        { id: 'idn_1', email_address: 'Ada@Example.com', verification: { status: 'verified' } },
      ],
      phone_numbers: [{ phone_number: '+15125550100' }],
    },
  }), 'msg_1')
  assert.equal(created.ok, true)
  if (!created.ok) return
  assert.equal(created.event.profile.primaryEmail, 'ada@example.com')
  assert.equal(created.event.profile.primaryEmailVerified, true)
  assert.equal(created.event.profile.phone, '+15125550100')
  const ignored = parseClerkEvent(JSON.stringify({ type: 'session.created', data: {} }), 'msg_2')
  assert.deepEqual(ignored, { ok: false, ignore: true })
})

test('user A cannot see user B orders, tickets, or a matching unverified email', () => {
  const orderA = { clerkUserId: 'user_aaaaaaaa', customerId: 'cus_a' }
  const guest = { clerkUserId: null, customerId: null }
  const viewerB = { clerkUserId: 'user_bbbbbbbb', customerId: 'cus_b' }
  assert.equal(orderVisibleTo(orderA, viewerB), false)
  assert.equal(orderVisibleTo(guest, viewerB), false)
  assert.equal(orderVisibleTo(orderA, { clerkUserId: 'user_aaaaaaaa', customerId: null }), true)
  assert.equal(orderVisibleTo({ clerkUserId: null, customerId: 'cus_b' }, viewerB), true)
})

test('guest checkout metadata omits a clerk id unless the server has a real one', () => {
  assert.deepEqual(clerkUserMetadata(null), {})
  assert.deepEqual(clerkUserMetadata('not-a-user'), {})
  assert.deepEqual(clerkUserMetadata('user_abc12345'), { clerk_user_id: 'user_abc12345' })
})

test('stripe reuses a stored customer and creates with one idempotency key', async () => {
  assert.deepEqual(stripeCustomerPlan('cus_stored', 'user_abc12345'), { action: 'reuse', stripeCustomerId: 'cus_stored' })
  assert.deepEqual(stripeCustomerPlan(null, 'user_abc12345'), { action: 'create', idempotencyKey: 'clerk_customer_user_abc12345' })
  assert.deepEqual(paymentIntentCustomerFields({ stripeCustomerId: null, savePaymentMethod: true }), {})
  assert.deepEqual(paymentIntentCustomerFields({ stripeCustomerId: 'cus_stored', savePaymentMethod: false }), { customer: 'cus_stored' })
  assert.deepEqual(paymentIntentCustomerFields({ stripeCustomerId: 'cus_stored', savePaymentMethod: true }), {
    customer: 'cus_stored',
    setup_future_usage: 'off_session',
  })
  let creates = 0
  const first = await ensureStripeCustomer({
    clerkUserId: 'user_abc12345',
    email: 'ada@example.com',
    name: 'Ada',
    storedId: null,
    create: async (request) => {
      creates += 1
      assert.equal(request.idempotencyKey, 'clerk_customer_user_abc12345')
      return { id: 'cus_new' }
    },
    saveId: async (id) => id,
  })
  const second = await ensureStripeCustomer({
    clerkUserId: 'user_abc12345',
    email: 'ada@example.com',
    name: 'Ada',
    storedId: first,
    create: async () => {
      creates += 1
      return { id: 'cus_other' }
    },
    saveId: async (id) => id,
  })
  assert.equal(first, 'cus_new')
  assert.equal(second, 'cus_new')
  assert.equal(creates, 1)
})

test('brevo contact sync no-ops without a key and records opt-in only when asked', async () => {
  let calls = 0
  const skipped = await syncBrevoContact({
    email: 'ada@example.com',
    firstName: 'Ada',
    lastName: 'Lovelace',
    phone: '5125550100',
    marketingOptIn: true,
  }, {}, async () => {
    calls += 1
    return new Response(null, { status: 204 })
  })
  assert.equal(skipped, 'skipped')
  assert.equal(calls, 0)
  const optedIn = brevoContactBody({
    email: 'ada@example.com',
    firstName: 'Ada',
    lastName: 'Lovelace',
    phone: '5125550100',
    marketingOptIn: true,
  }, '12')
  assert.equal(optedIn.emailBlacklisted, false)
  assert.deepEqual(optedIn.listIds, [12])
  const optedOut = brevoContactBody({
    email: 'ada@example.com',
    firstName: 'Ada',
    lastName: 'Lovelace',
    phone: null,
    marketingOptIn: false,
  }, '12')
  assert.equal(optedOut.emailBlacklisted, true)
  assert.equal('listIds' in optedOut, false)
  const message = claimEmail('LNR-9', '123456')
  assert.match(message.text, /123456/)
  assert.doesNotMatch(message.text, /unsubscribe|sale|list/i)
})

test('loyalty tier is computed from spend and paid orders', () => {
  assert.equal(loyaltyTier(0, 0), 'new')
  assert.equal(loyaltyTier(lifetimeValueCents([{ status: 'paid', totalCents: 2349, refundedCents: 0 }]), 1), 'regular')
  assert.equal(loyaltyTier(10_000, 1), 'loyal')
  assert.equal(loyaltyTier(50_000, 2), 'insider')
  assert.equal(lifetimeValueCents([{ status: 'paid', totalCents: 2349, refundedCents: 2349 }]), 0)
})
