import crypto from 'node:crypto'
import { ConfigError, requireEnv } from './config'

export type TicketTokenPayload = {
  tid: string
  eid: string
  v: number
  kid: string
}

export type SigningKeys = {
  kid: string
  privateKey: crypto.KeyObject
  publicKeys: Record<string, crypto.KeyObject>
}

function unescapePem(value: string): string {
  return value.includes('\\n') ? value.replace(/\\n/g, '\n') : value
}

function publicDer(key: crypto.KeyObject): Buffer {
  const publicKey = key.type === 'public' ? key : crypto.createPublicKey(key)
  const exported = publicKey.export({ type: 'spki', format: 'der' })
  return Buffer.isBuffer(exported) ? exported : Buffer.from(exported)
}

export function loadSigningKeys(): SigningKeys {
  const kid = requireEnv('TICKET_SIGNING_KEY_ID')
  const privateKey = crypto.createPrivateKey(unescapePem(requireEnv('TICKET_SIGNING_PRIVATE_KEY')))
  const publicKeys = loadPublicKeys()
  const current = publicKeys[kid]
  if (!current) {
    throw new ConfigError(`TICKET_SIGNING_PUBLIC_KEYS has no entry for TICKET_SIGNING_KEY_ID ${kid}`)
  }
  if (!publicDer(privateKey).equals(publicDer(current))) {
    throw new ConfigError(`TICKET_SIGNING_PRIVATE_KEY does not match the public key for ${kid}`)
  }
  return { kid, privateKey, publicKeys }
}

/** Public keys only. Door scanners use this and never receive the private key. */
export function loadPublicKeys(): Record<string, crypto.KeyObject> {
  const raw = requireEnv('TICKET_SIGNING_PUBLIC_KEYS')
  let parsed: unknown
  try {
    parsed = JSON.parse(raw)
  } catch {
    throw new ConfigError('TICKET_SIGNING_PUBLIC_KEYS must be a JSON object of key id to SPKI PEM')
  }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new ConfigError('TICKET_SIGNING_PUBLIC_KEYS must be a JSON object of key id to SPKI PEM')
  }
  const publicKeys: Record<string, crypto.KeyObject> = {}
  for (const [id, pem] of Object.entries(parsed)) {
    if (typeof pem !== 'string' || !pem.trim()) {
      throw new ConfigError(`TICKET_SIGNING_PUBLIC_KEYS entry ${id} is empty`)
    }
    publicKeys[id] = crypto.createPublicKey(unescapePem(pem))
  }
  if (Object.keys(publicKeys).length === 0) {
    throw new ConfigError('TICKET_SIGNING_PUBLIC_KEYS must include at least one key')
  }
  return publicKeys
}

function canonicalPayload(payload: TicketTokenPayload): Buffer {
  return Buffer.from(JSON.stringify({
    eid: payload.eid,
    kid: payload.kid,
    tid: payload.tid,
    v: payload.v,
  }))
}

export function signTicketToken(payload: TicketTokenPayload, keys: Pick<SigningKeys, 'privateKey' | 'kid'>): string {
  if (payload.kid !== keys.kid) {
    throw new ConfigError(`Refusing to sign ticket ${payload.tid} with key ${payload.kid}; current key is ${keys.kid}`)
  }
  const body = canonicalPayload(payload)
  const signature = crypto.sign(null, body, keys.privateKey)
  return `${body.toString('base64url')}~${signature.toString('base64url')}`
}

export type VerifyResult =
  | { ok: true; payload: TicketTokenPayload }
  | { ok: false; reason: 'malformed' | 'unknown_key' | 'bad_signature' }

export function verifyTicketToken(
  token: string,
  publicKeys: Record<string, crypto.KeyObject>,
): VerifyResult {
  const separator = token.indexOf('~')
  if (separator <= 0 || separator !== token.lastIndexOf('~')) {
    return { ok: false, reason: 'malformed' }
  }
  let body: Buffer
  let signature: Buffer
  try {
    body = Buffer.from(token.slice(0, separator), 'base64url')
    signature = Buffer.from(token.slice(separator + 1), 'base64url')
  } catch {
    return { ok: false, reason: 'malformed' }
  }
  let parsed: unknown
  try {
    parsed = JSON.parse(body.toString('utf8'))
  } catch {
    return { ok: false, reason: 'malformed' }
  }
  if (!isPayload(parsed)) return { ok: false, reason: 'malformed' }
  if (!canonicalPayload(parsed).equals(body)) return { ok: false, reason: 'malformed' }
  const key = publicKeys[parsed.kid]
  if (!key) return { ok: false, reason: 'unknown_key' }
  const valid = crypto.verify(null, body, key, signature)
  if (!valid) return { ok: false, reason: 'bad_signature' }
  return { ok: true, payload: parsed }
}

function isPayload(value: unknown): value is TicketTokenPayload {
  if (!value || typeof value !== 'object') return false
  const record = value as Record<string, unknown>
  return typeof record.tid === 'string'
    && record.tid.length > 0
    && typeof record.eid === 'string'
    && record.eid.length > 0
    && typeof record.kid === 'string'
    && record.kid.length > 0
    && typeof record.v === 'number'
    && Number.isInteger(record.v)
    && record.v > 0
}
