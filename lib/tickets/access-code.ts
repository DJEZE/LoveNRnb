import crypto from 'node:crypto'

export const TICKET_ACCESS_COOKIE = 'ticket_access'
export { INVALID_ACCESS_MESSAGE, LOOKUP_MESSAGE } from './access-messages'
export const ACCESS_CODE_TTL_MS = 15 * 60 * 1000
export const ACCESS_SESSION_TTL_MS = 12 * 60 * 60 * 1000
export const TRANSFER_TTL_MS = 48 * 60 * 60 * 1000

export function normalizeEmail(email: string | null | undefined): string | null {
  const value = email?.trim().toLowerCase() ?? ''
  if (!value || value.length > 254) return null
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)) return null
  return value
}

export function emailsMatch(left: string | null | undefined, right: string | null | undefined): boolean {
  const a = normalizeEmail(left)
  const b = normalizeEmail(right)
  return Boolean(a && b && a === b)
}

export function newAccessCode(randomInt: (max: number) => number = (max) => crypto.randomInt(max)): string {
  return randomInt(1_000_000).toString().padStart(6, '0')
}

export function newAccessToken(bytes: (size: number) => Buffer = (size) => crypto.randomBytes(size)): string {
  return bytes(32).toString('base64url')
}

export function newSecretSalt(bytes: (size: number) => Buffer = (size) => crypto.randomBytes(size)): string {
  return bytes(16).toString('base64url')
}

export function hashAccessSecret(salt: string, secret: string): string {
  return crypto.createHash('sha256').update(`${salt}:${secret}`).digest('hex')
}

export function hashToken(token: string): string {
  return crypto.createHash('sha256').update(token).digest('hex')
}

export function hashEmail(email: string): string {
  return crypto.createHash('sha256').update(normalizeEmail(email) ?? '').digest('hex')
}

export function hashIp(ip: string): string {
  return crypto.createHash('sha256').update(ip.trim() || 'unknown').digest('hex')
}

export function secretMatches(salt: string, secret: string, hash: string): boolean {
  const actual = Buffer.from(hashAccessSecret(salt, secret))
  const expected = Buffer.from(hash)
  if (actual.length !== expected.length) return false
  return crypto.timingSafeEqual(actual, expected)
}

export function codeFromEmail(text: string): string {
  return text.match(/Code:\s*(\d{6})/)?.[1] ?? ''
}

export function tokenFromEmail(text: string): string {
  const match = text.match(/[?&]token=([A-Za-z0-9_-]+)/)
  return match ? decodeURIComponent(match[1]) : ''
}
