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

const PEM_LINE = 64

export type SigningKeyHealth = {
  publicKeys: 'ok' | 'error'
  signingKey: 'ok' | 'error'
  kid: string
  matches: boolean
  error?: string
}

/** Rebuild a PEM that was pasted into a dashboard (spaces, quotes, or literal \\n). */
export function normalizePem(value: string, kind: 'PUBLIC KEY' | 'PRIVATE KEY'): string {
  let text = value.trim()
  while (
    text.length >= 2
    && ((text.startsWith('"') && text.endsWith('"')) || (text.startsWith("'") && text.endsWith("'")))
  ) {
    text = text.slice(1, -1).trim()
  }
  text = text
    .replace(/\\\\r\\\\n/g, '\n')
    .replace(/\\\\n/g, '\n')
    .replace(/\\r\\n/g, '\n')
    .replace(/\\n/g, '\n')
    .replace(/\r\n/g, '\n')
    .replace(/\r/g, '\n')
  const body = pemBody(text).replace(/\s+/g, '')
  const lines: string[] = []
  for (let offset = 0; offset < body.length; offset += PEM_LINE) {
    lines.push(body.slice(offset, offset + PEM_LINE))
  }
  return `-----BEGIN ${kind}-----\n${lines.join('\n')}\n-----END ${kind}-----\n`
}

function pemBody(text: string): string {
  const begin = text.search(/-----BEGIN [A-Z0-9 ]+-----/)
  const end = text.search(/-----END [A-Z0-9 ]+-----/)
  if (begin === -1 || end === -1 || end < begin) return text
  const afterBegin = text.slice(begin).replace(/^-----BEGIN [A-Z0-9 ]+-----/, '')
  const endAt = afterBegin.search(/-----END [A-Z0-9 ]+-----/)
  if (endAt === -1) return text
  return afterBegin.slice(0, endAt)
}

function publicDer(key: crypto.KeyObject): Buffer {
  const publicKey = key.type === 'public' ? key : crypto.createPublicKey(key)
  const exported = publicKey.export({ type: 'spki', format: 'der' })
  return Buffer.isBuffer(exported) ? exported : Buffer.from(exported)
}

function parsePrivateKey(pem: string, kid: string): crypto.KeyObject {
  try {
    return crypto.createPrivateKey(normalizePem(pem, 'PRIVATE KEY'))
  } catch (error) {
    if (error instanceof ConfigError) throw error
    throw new ConfigError(`TICKET_SIGNING_PRIVATE_KEY for key id ${kid} is not a valid private key`)
  }
}

function parsePublicKey(pem: string, id: string): crypto.KeyObject {
  try {
    return crypto.createPublicKey(normalizePem(pem, 'PUBLIC KEY'))
  } catch (error) {
    if (error instanceof ConfigError) throw error
    throw new ConfigError(`TICKET_SIGNING_PUBLIC_KEYS entry ${id} is not a valid public key`)
  }
}

export function loadSigningKeys(): SigningKeys {
  const kid = requireEnv('TICKET_SIGNING_KEY_ID')
  const privateKey = parsePrivateKey(requireEnv('TICKET_SIGNING_PRIVATE_KEY'), kid)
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
    publicKeys[id] = parsePublicKey(pem, id)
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

/** Load the configured keys and prove the current pair can sign and verify. Never includes key material. */
export function signingKeyHealth(): SigningKeyHealth {
  const kid = process.env.TICKET_SIGNING_KEY_ID?.trim() ?? ''
  let publicKeys: 'ok' | 'error' = 'error'
  let signingKey: 'ok' | 'error' = 'error'
  let matches = false
  let resolvedKid = kid
  const errors: string[] = []

  try {
    loadPublicKeys()
    publicKeys = 'ok'
  } catch (error) {
    errors.push(configMessage(error, 'TICKET_SIGNING_PUBLIC_KEYS could not be loaded'))
  }

  try {
    const keys = loadSigningKeys()
    resolvedKid = keys.kid
    publicKeys = 'ok'
    const payload = { tid: 'health', eid: 'health', v: 1, kid: keys.kid }
    const verified = verifyTicketToken(signTicketToken(payload, keys), keys.publicKeys)
    matches = verified.ok
      && verified.payload.tid === payload.tid
      && verified.payload.eid === payload.eid
      && verified.payload.kid === payload.kid
      && verified.payload.v === payload.v
    signingKey = matches ? 'ok' : 'error'
    if (!matches) errors.push('Throwaway ticket token did not verify')
  } catch (error) {
    const message = configMessage(error, 'Ticket signing key could not be loaded')
    if (!errors.includes(message)) errors.push(message)
  }

  return {
    publicKeys,
    signingKey,
    kid: resolvedKid,
    matches,
    ...(errors.length > 0 ? { error: errors.join('; ') } : {}),
  }
}

function configMessage(error: unknown, fallback: string): string {
  return error instanceof ConfigError ? error.message : fallback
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
