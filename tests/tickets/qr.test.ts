import './env'
import assert from 'node:assert/strict'
import crypto from 'node:crypto'
import test from 'node:test'
import { NextRequest } from 'next/server'
import { GET as getHealth } from '../../app/api/admin/ticket-keys/health/route'
import { GET as getQr } from '../../app/api/tickets/qr/[token]/route'
import { createSession, hashPassword, SESSION_COOKIE } from '../../lib/admin/auth'
import { ConfigError } from '../../lib/tickets/config'
import { getPrisma } from '../../lib/tickets/db'
import { decideEntry } from '../../lib/tickets/entry'
import { constructTicketEvent } from '../../lib/tickets/payments'
import { getTicketStripe } from '../../lib/tickets/payments'
import {
  loadPublicKeys,
  loadSigningKeys,
  normalizePem,
  signTicketToken,
  signingKeyHealth,
  verifyTicketToken,
} from '../../lib/tickets/qr'

function pair(kid: string) {
  const { publicKey, privateKey } = crypto.generateKeyPairSync('ed25519')
  return { kid, publicKey, privateKey }
}

test('Ed25519 QR verifies, rejects tampering, and rotates by key id', () => {
  const current = pair('k1')
  const retired = pair('k0')
  const keys = {
    [current.kid]: current.publicKey,
    [retired.kid]: retired.publicKey,
  }
  const token = signTicketToken(
    { tid: 'ticket_1', eid: 'event_1', v: 1, kid: 'k1' },
    { kid: 'k1', privateKey: current.privateKey },
  )
  const verified = verifyTicketToken(token, keys)
  assert.equal(verified.ok, true)
  if (verified.ok) {
    assert.equal(verified.payload.tid, 'ticket_1')
    assert.equal(verified.payload.kid, 'k1')
  }

  const [body, signature] = token.split('~')
  const raw = Buffer.from(body, 'base64url')
  raw[0] = raw[0] ^ 0xff
  assert.equal(verifyTicketToken(`${raw.toString('base64url')}~${signature}`, keys).ok, false)
  const sig = Buffer.from(signature, 'base64url')
  sig[0] = sig[0] ^ 0xff
  assert.equal(verifyTicketToken(`${body}~${sig.toString('base64url')}`, keys).ok, false)
  assert.equal(verifyTicketToken('not-a-token', keys).ok, false)

  const oldToken = signTicketToken(
    { tid: 'ticket_old', eid: 'event_1', v: 2, kid: 'k0' },
    { kid: 'k0', privateKey: retired.privateKey },
  )
  assert.equal(verifyTicketToken(oldToken, keys).ok, true)
  const withoutRetired = { k1: current.publicKey }
  const retiredResult = verifyTicketToken(oldToken, withoutRetired)
  assert.equal(retiredResult.ok, false)
  if (!retiredResult.ok) assert.equal(retiredResult.reason, 'unknown_key')
  assert.equal(verifyTicketToken(token, withoutRetired).ok, true)
})

test('normalizePem round-trips a pasted Ed25519 key', () => {
  const { publicKey, privateKey } = crypto.generateKeyPairSync('ed25519')
  const publicPem = publicKey.export({ type: 'spki', format: 'pem' }).toString()
  const privatePem = privateKey.export({ type: 'pkcs8', format: 'pem' }).toString()
  for (const [pem, kind] of [
    [publicPem, 'PUBLIC KEY'],
    [privatePem, 'PRIVATE KEY'],
  ] as const) {
    const body = pem
      .replace(`-----BEGIN ${kind}-----`, '')
      .replace(`-----END ${kind}-----`, '')
      .replace(/\s+/g, '')
    const forms = [
      pem,
      pem.replace(/\n/g, ' '),
      pem.replace(/\n/g, ''),
      pem.replace(/\n/g, '\\n'),
      pem.replace(/\n/g, '\\\\n'),
      pem.replace(/\n/g, '\\r\\n'),
      pem.replace(/\n/g, '\r\n'),
      `"${pem}"`,
      `'${pem.replace(/\n/g, '\\n')}'`,
      body,
    ]
    for (const mangled of forms) {
      assert.equal(normalizePem(mangled, kind), pem)
    }
  }
  const longBody = 'A'.repeat(130)
  const wrapped = normalizePem(`-----BEGIN PUBLIC KEY----- ${longBody} -----END PUBLIC KEY-----`, 'PUBLIC KEY')
  assert.equal(wrapped, [
    '-----BEGIN PUBLIC KEY-----',
    'A'.repeat(64),
    'A'.repeat(64),
    'AA',
    '-----END PUBLIC KEY-----',
    '',
  ].join('\n'))
})

test('mangled signing keys still verify, and garbage keys throw ConfigError', async () => {
  const previous = {
    kid: process.env.TICKET_SIGNING_KEY_ID,
    privateKey: process.env.TICKET_SIGNING_PRIVATE_KEY,
    publicKeys: process.env.TICKET_SIGNING_PUBLIC_KEYS,
  }
  const { publicKey, privateKey } = crypto.generateKeyPairSync('ed25519')
  const publicPem = publicKey.export({ type: 'spki', format: 'pem' }).toString()
  const privatePem = privateKey.export({ type: 'pkcs8', format: 'pem' }).toString()
  const publicGarbage = 'not-a-public-key-zzzz'
  const privateGarbage = 'not-a-private-key-yyyy'
  try {
    process.env.TICKET_SIGNING_KEY_ID = 'k9'
    process.env.TICKET_SIGNING_PRIVATE_KEY = `"${privatePem.replace(/\n/g, '\\n')}"`
    process.env.TICKET_SIGNING_PUBLIC_KEYS = JSON.stringify({
      k9: publicPem.replace(/\n/g, ' '),
    })
    const keys = loadSigningKeys()
    const token = signTicketToken({ tid: 'ticket_pasted', eid: 'event_pasted', v: 1, kid: 'k9' }, keys)
    const verified = verifyTicketToken(token, loadPublicKeys())
    assert.equal(verified.ok, true)
    const healthy = signingKeyHealth()
    assert.equal(healthy.publicKeys, 'ok')
    assert.equal(healthy.signingKey, 'ok')
    assert.equal(healthy.kid, 'k9')
    assert.equal(healthy.matches, true)
    assert.equal(healthy.error, undefined)
    assert.equal(JSON.stringify(healthy).includes('BEGIN'), false)
    assert.equal(JSON.stringify(healthy).includes(privatePem.slice(30, 50)), false)

    process.env.TICKET_SIGNING_KEY_ID = 'k1'
    process.env.TICKET_SIGNING_PRIVATE_KEY = privatePem
    process.env.TICKET_SIGNING_PUBLIC_KEYS = JSON.stringify({ k1: publicGarbage })
    assert.throws(() => loadPublicKeys(), (error: unknown) => {
      assert.ok(error instanceof ConfigError)
      assert.match((error as Error).message, /TICKET_SIGNING_PUBLIC_KEYS/)
      assert.match((error as Error).message, /k1/)
      assert.equal((error as Error).message.includes(publicGarbage), false)
      assert.doesNotMatch((error as Error).message, /DECODER|1E08010C/)
      return true
    })

    process.env.TICKET_SIGNING_PUBLIC_KEYS = JSON.stringify({ k1: publicPem })
    process.env.TICKET_SIGNING_PRIVATE_KEY = privateGarbage
    assert.throws(() => loadSigningKeys(), (error: unknown) => {
      assert.ok(error instanceof ConfigError)
      assert.match((error as Error).message, /TICKET_SIGNING_PRIVATE_KEY/)
      assert.match((error as Error).message, /k1/)
      assert.equal((error as Error).message.includes(privateGarbage), false)
      assert.doesNotMatch((error as Error).message, /DECODER|1E08010C/)
      return true
    })

    process.env.TICKET_SIGNING_PUBLIC_KEYS = JSON.stringify({ k1: publicGarbage })
    const broken = signingKeyHealth()
    assert.equal(broken.publicKeys, 'error')
    assert.equal(broken.signingKey, 'error')
    assert.equal(broken.matches, false)
    assert.match(broken.error ?? '', /TICKET_SIGNING_PUBLIC_KEYS/)
    assert.match(broken.error ?? '', /TICKET_SIGNING_PRIVATE_KEY/)
    assert.equal((broken.error ?? '').includes(publicGarbage), false)
    assert.equal((broken.error ?? '').includes(privateGarbage), false)

    process.env.TICKET_SIGNING_KEY_ID = previous.kid
    process.env.TICKET_SIGNING_PRIVATE_KEY = previous.privateKey
    process.env.TICKET_SIGNING_PUBLIC_KEYS = previous.publicKeys

    const malformed = await decideEntry('badtoken')
    assert.deepEqual(malformed, { ok: false, reason: 'malformed' })
    assert.equal('ticketId' in malformed, false)

    const qr = await getQr(
      new NextRequest('http://localhost/api/tickets/qr/badtoken'),
      { params: Promise.resolve({ token: 'badtoken' }) },
    )
    assert.equal(qr.status, 404)

    const { default: passPage } = await import('../../app/pass/[token]/page')
    await assert.rejects(
      () => passPage({ params: Promise.resolve({ token: 'badtoken' }) }),
      (error: unknown) => {
        assert.equal((error as { digest?: string }).digest, 'NEXT_HTTP_ERROR_FALLBACK;404')
        return true
      },
    )

    process.env.TICKET_SIGNING_PUBLIC_KEYS = JSON.stringify({ k1: publicGarbage })
    const unavailable = await getQr(
      new NextRequest('http://localhost/api/tickets/qr/badtoken'),
      { params: Promise.resolve({ token: 'badtoken' }) },
    )
    assert.equal(unavailable.status, 503)
    assert.equal((await unavailable.text()).includes(publicGarbage), false)

    process.env.TICKET_SIGNING_PUBLIC_KEYS = previous.publicKeys
    const prisma = getPrisma()
    const admin = await prisma.adminUser.create({
      data: {
        email: `keys-health-${crypto.randomUUID()}@lovenrnb.test`,
        passwordHash: await hashPassword('local-test-password'),
        role: 'admin',
      },
    })
    const cookie = await createSession(admin.id)
    const denied = await getHealth(new NextRequest('http://localhost/api/admin/ticket-keys/health'))
    assert.equal(denied.status, 401)
    const allowed = await getHealth(new NextRequest('http://localhost/api/admin/ticket-keys/health', {
      headers: { cookie: `${SESSION_COOKIE}=${cookie}` },
    }))
    assert.equal(allowed.status, 200)
    const body = await allowed.json() as {
      publicKeys: string
      signingKey: string
      kid: string
      matches: boolean
      error?: string
    }
    assert.equal(body.publicKeys, 'ok')
    assert.equal(body.signingKey, 'ok')
    assert.equal(body.matches, true)
    assert.equal(body.kid, previous.kid)
    assert.equal(body.error, undefined)
    assert.equal(JSON.stringify(body).includes('BEGIN'), false)
  } finally {
    if (previous.kid === undefined) delete process.env.TICKET_SIGNING_KEY_ID
    else process.env.TICKET_SIGNING_KEY_ID = previous.kid
    if (previous.privateKey === undefined) delete process.env.TICKET_SIGNING_PRIVATE_KEY
    else process.env.TICKET_SIGNING_PRIVATE_KEY = previous.privateKey
    if (previous.publicKeys === undefined) delete process.env.TICKET_SIGNING_PUBLIC_KEYS
    else process.env.TICKET_SIGNING_PUBLIC_KEYS = previous.publicKeys
  }
})

test('ticket webhook signature rejects a tampered body', () => {
  const payload = JSON.stringify({
    id: 'evt_sig',
    object: 'event',
    type: 'checkout.session.expired',
    data: { object: { id: 'cs_test_sig', object: 'checkout.session' } },
  })
  const header = getTicketStripe().webhooks.generateTestHeaderString({
    payload,
    secret: process.env.STRIPE_TICKETS_WEBHOOK_SECRET!,
  })
  const event = constructTicketEvent(payload, header)
  assert.equal(event.id, 'evt_sig')
  assert.throws(() => constructTicketEvent(payload, `${header}tamper`))
  assert.throws(() => constructTicketEvent(`${payload} `, header))
})
