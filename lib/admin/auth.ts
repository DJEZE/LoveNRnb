import crypto from 'node:crypto'
import { getPrisma } from '@/lib/tickets/db'
import type { AdminUser } from '@prisma/client'

export { signAdminJWT, verifyAdminJWT, ADMIN_JWT_COOKIE } from './jwt'

const SESSION_TTL_DAYS = 30
const PBKDF2_ITERATIONS = 100_000
const PBKDF2_KEYLEN = 64
const PBKDF2_DIGEST = 'sha256'

export { AdminUser }

export async function hashPassword(password: string): Promise<string> {
  const salt = crypto.randomBytes(16).toString('base64')
  const hash = await new Promise<Buffer>((resolve, reject) => {
    crypto.pbkdf2(password, salt, PBKDF2_ITERATIONS, PBKDF2_KEYLEN, PBKDF2_DIGEST, (err, key) => {
      if (err) reject(err)
      else resolve(key)
    })
  })
  return `pbkdf2:${PBKDF2_DIGEST}:${PBKDF2_ITERATIONS}:${salt}:${hash.toString('base64')}`
}

export async function verifyPassword(password: string, stored: string): Promise<boolean> {
  const parts = stored.split(':')
  if (parts.length !== 5 || parts[0] !== 'pbkdf2') return false
  const [, digest, iterStr, salt, expected] = parts
  const iterations = parseInt(iterStr, 10)
  if (isNaN(iterations)) return false
  const hash = await new Promise<Buffer>((resolve, reject) => {
    crypto.pbkdf2(password, salt, iterations, PBKDF2_KEYLEN, digest, (err, key) => {
      if (err) reject(err)
      else resolve(key)
    })
  })
  const actual = hash.toString('base64')
  return crypto.timingSafeEqual(Buffer.from(actual), Buffer.from(expected))
}

export async function createSession(adminUserId: string): Promise<string> {
  const token = crypto.randomBytes(32).toString('hex')
  const expiresAt = new Date(Date.now() + SESSION_TTL_DAYS * 24 * 60 * 60 * 1000)
  await getPrisma().adminSession.create({
    data: { token, adminUserId, expiresAt },
  })
  return token
}

export async function verifySession(token: string): Promise<AdminUser | null> {
  if (!token || token.length !== 64) return null
  const session = await getPrisma().adminSession.findUnique({
    where: { token },
    include: { adminUser: true },
  })
  if (!session) return null
  if (session.expiresAt < new Date()) {
    await getPrisma().adminSession.delete({ where: { token } }).catch(() => {})
    return null
  }
  if (!session.adminUser.isActive) return null
  // Door staff only use the app's door mode. They never get web admin access.
  if (session.adminUser.role === 'door_staff') return null
  return session.adminUser
}

export async function deleteSession(token: string): Promise<void> {
  await getPrisma().adminSession.deleteMany({ where: { token } }).catch(() => {})
}

export const SESSION_COOKIE = 'admin_session'
export const SCANNER_COOKIE = 'scanner_token'

export async function createScannerToken(label: string, adminUserId: string): Promise<{ token: string; id: string }> {
  const token = crypto.randomBytes(32).toString('hex')
  const record = await getPrisma().scannerToken.create({
    data: { token, label, createdByAdminUserId: adminUserId },
  })
  return { token, id: record.id }
}

export async function verifyScannerToken(token: string): Promise<boolean> {
  if (!token || token.length !== 64) return false
  const record = await getPrisma().scannerToken.findUnique({ where: { token } })
  return !!record?.isActive
}

export async function listScannerTokens() {
  return getPrisma().scannerToken.findMany({ orderBy: { createdAt: 'desc' } })
}

export async function revokeScannerToken(id: string): Promise<void> {
  await getPrisma().scannerToken.update({ where: { id }, data: { isActive: false } })
}

export function sessionCookieOptions(token: string, maxAge?: number) {
  return {
    name: SESSION_COOKIE,
    value: token,
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'strict' as const,
    path: '/',
    maxAge: maxAge ?? SESSION_TTL_DAYS * 24 * 60 * 60,
  }
}
