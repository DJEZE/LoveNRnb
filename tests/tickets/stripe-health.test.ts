import './env'
import assert from 'node:assert/strict'
import crypto from 'node:crypto'
import { after, test } from 'node:test'
import { NextRequest } from 'next/server'
import Stripe from 'stripe'
import { GET as getStripeHealth } from '../../app/api/admin/health/stripe/route'
import { createSession, hashPassword, SESSION_COOKIE } from '../../lib/admin/auth'
import { stripeBalance, STRIPE_HEALTH_TIMEOUT_MS } from '../../lib/stripe-health'
import { getPrisma } from '../../lib/tickets/db'

const SECRET_MARK = 'healthkeymaterial'

after(async () => {
  await getPrisma().$disconnect()
})

function keyFor(mode: 'live' | 'test'): string {
  const prefix = mode === 'live' ? 'sk_live_' : 'sk_test_'
  return `${prefix}${SECRET_MARK}${crypto.randomBytes(8).toString('hex')}`
}

function assertNoSecret(text: string, secret: string) {
  assert.equal(text.includes(secret), false)
  assert.equal(text.includes(SECRET_MARK), false)
  assert.equal(text.includes('sk_live_'), false)
  assert.equal(text.includes('sk_test_'), false)
  assert.equal(text.includes('rk_live_'), false)
  assert.equal(text.includes('rk_test_'), false)
}

function useKey(secret: string): () => void {
  const previous = process.env.STRIPE_SECRET_KEY
  process.env.STRIPE_SECRET_KEY = secret
  return () => {
    if (previous === undefined) delete process.env.STRIPE_SECRET_KEY
    else process.env.STRIPE_SECRET_KEY = previous
  }
}

function captureErrors() {
  const lines: string[] = []
  const original = console.error
  console.error = (...args: unknown[]) => {
    lines.push(args.map((arg) => String(arg)).join(' '))
  }
  return {
    lines,
    restore() {
      console.error = original
    },
  }
}

async function adminRequest(): Promise<NextRequest> {
  const admin = await getPrisma().adminUser.create({
    data: {
      email: `stripe-health-${crypto.randomUUID()}@lovenrnb.test`,
      passwordHash: await hashPassword('local-test-password'),
      role: 'admin',
    },
  })
  const cookie = await createSession(admin.id)
  return new NextRequest('http://localhost/api/admin/health/stripe', {
    headers: { cookie: `${SESSION_COOKIE}=${cookie}` },
  })
}

test('stripe health reports a working key without the key or the balance', async (t) => {
  const secret = keyFor('test')
  const restore = useKey(secret)
  const logs = captureErrors()
  t.mock.method(stripeBalance, 'retrieve', async (options?: Stripe.RequestOptions) => {
    assert.equal(options?.timeout, STRIPE_HEALTH_TIMEOUT_MS)
    assert.equal(options?.maxNetworkRetries, 0)
    return {
      object: 'balance',
      livemode: false,
      available: [{ amount: 424242, currency: 'usd' }],
      pending: [{ amount: 111, currency: 'usd' }],
    }
  })
  try {
    const res = await getStripeHealth(await adminRequest())
    assert.equal(res.status, 200)
    const text = await res.text()
    assert.deepEqual(JSON.parse(text), { stripe: { ok: true, mode: 'test' } })
    assertNoSecret(text, secret)
    assert.equal(text.includes('424242'), false)
    assert.equal(text.includes('111'), false)
    assert.equal(logs.lines.some((line) => line.includes('stripe_health_failed')), false)
    assertNoSecret(logs.lines.join('\n'), secret)
  } finally {
    logs.restore()
    restore()
  }
})

test('stripe health reports an authentication error without the key', async (t) => {
  const secret = keyFor('live')
  const restore = useKey(secret)
  const logs = captureErrors()
  t.mock.method(stripeBalance, 'retrieve', async () => {
    throw new Stripe.errors.StripeAuthenticationError({
      message: `Invalid API Key provided: ${secret}`,
      type: 'authentication_error',
      statusCode: 401,
    })
  })
  try {
    const res = await getStripeHealth(await adminRequest())
    assert.equal(res.status, 200)
    const text = await res.text()
    assert.deepEqual(JSON.parse(text), {
      stripe: { ok: false, mode: 'live', error: 'authentication_error' },
    })
    assertNoSecret(text, secret)
    const failed = logs.lines.filter((line) => line.includes('stripe_health_failed'))
    assert.equal(failed.length, 1)
    const logged = JSON.parse(failed[0]) as { level: string; msg: string; mode: string; error: string }
    assert.deepEqual(logged, {
      level: 'error',
      msg: 'stripe_health_failed',
      mode: 'live',
      error: 'authentication_error',
    })
    assertNoSecret(failed[0], secret)
    assert.equal(failed[0].includes('Invalid API Key'), false)
  } finally {
    logs.restore()
    restore()
  }
})

test('stripe health rejects a missing admin session', async (t) => {
  const secret = keyFor('live')
  const restore = useKey(secret)
  let calls = 0
  t.mock.method(stripeBalance, 'retrieve', async () => {
    calls += 1
    return { available: [{ amount: 424242 }] }
  })
  try {
    const res = await getStripeHealth(new NextRequest('http://localhost/api/admin/health/stripe'))
    assert.equal(res.status, 401)
    const text = await res.text()
    assert.deepEqual(JSON.parse(text), { error: 'Unauthorized' })
    assertNoSecret(text, secret)
    assert.equal(calls, 0)
  } finally {
    restore()
  }
})
