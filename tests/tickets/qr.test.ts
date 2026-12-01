import './env'
import assert from 'node:assert/strict'
import crypto from 'node:crypto'
import test from 'node:test'
import { signTicketToken, verifyTicketToken } from '../../lib/tickets/qr'
import { constructTicketEvent } from '../../lib/tickets/payments'
import { getTicketStripe } from '../../lib/tickets/payments'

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
