import crypto from 'node:crypto'

const TOLERANCE_SECONDS = 5 * 60

export function verifySvixSignature(input: {
  secret: string
  id: string
  timestamp: string
  signature: string
  body: string
  now?: number
}): boolean {
  const key = signingKey(input.secret)
  if (!key || !input.id || !input.timestamp || !input.signature) return false
  const timestamp = Number(input.timestamp)
  if (!Number.isInteger(timestamp)) return false
  const now = input.now ?? Math.floor(Date.now() / 1000)
  if (Math.abs(now - timestamp) > TOLERANCE_SECONDS) return false
  const expected = crypto
    .createHmac('sha256', key)
    .update(`${input.id}.${input.timestamp}.${input.body}`)
    .digest('base64')
  const expectedBuf = Buffer.from(expected)
  return input.signature.split(' ').some((part) => {
    const value = part.startsWith('v1,') ? part.slice(3) : ''
    if (!value) return false
    const actual = Buffer.from(value)
    if (actual.length !== expectedBuf.length) return false
    return crypto.timingSafeEqual(actual, expectedBuf)
  })
}

function signingKey(secret: string): Buffer | null {
  const trimmed = secret.trim()
  if (!trimmed) return null
  const encoded = trimmed.startsWith('whsec_') ? trimmed.slice('whsec_'.length) : trimmed
  try {
    const key = Buffer.from(encoded, 'base64')
    if (key.length === 0) return null
    return key
  } catch {
    return null
  }
}
