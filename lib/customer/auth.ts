import { randomBytes, scrypt, timingSafeEqual } from 'crypto'
import { promisify } from 'util'
import { getPrisma } from '@/lib/tickets/db'

const scryptAsync = promisify(scrypt)

export const SESSION_COOKIE = 'cnrb_session'
const SESSION_DAYS = 30
const VERIFY_HOURS = 24
const RESET_HOURS = 1

// ---- passwords ----

export async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(16).toString('hex')
  const derived = (await scryptAsync(password, salt, 64)) as Buffer
  return `${salt}:${derived.toString('hex')}`
}

export async function verifyPassword(password: string, hash: string): Promise<boolean> {
  try {
    const [salt, stored] = hash.split(':')
    const derived = (await scryptAsync(password, salt, 64)) as Buffer
    const storedBuf = Buffer.from(stored, 'hex')
    return timingSafeEqual(derived, storedBuf)
  } catch {
    return false
  }
}

// ---- sessions ----

export async function createSession(customerId: string): Promise<string> {
  const token = randomBytes(32).toString('hex')
  const expiresAt = new Date(Date.now() + SESSION_DAYS * 24 * 60 * 60 * 1000)
  await getPrisma().customerSession.create({
    data: { id: randomBytes(8).toString('hex'), token, customerId, expiresAt },
  })
  return token
}

export async function getSessionCustomer(token: string) {
  if (!token) return null
  const session = await getPrisma().customerSession.findUnique({
    where: { token },
    include: { customer: true },
  })
  if (!session || session.expiresAt < new Date()) return null
  return session.customer
}

export async function deleteSession(token: string): Promise<void> {
  await getPrisma().customerSession.deleteMany({ where: { token } }).catch(() => {})
}

// ---- email verification ----

export async function createVerifyToken(customerId: string): Promise<string> {
  await getPrisma().emailVerifyToken.deleteMany({ where: { customerId } })
  const token = randomBytes(32).toString('hex')
  const expiresAt = new Date(Date.now() + VERIFY_HOURS * 60 * 60 * 1000)
  await getPrisma().emailVerifyToken.create({
    data: { id: randomBytes(8).toString('hex'), token, customerId, expiresAt },
  })
  return token
}

export async function consumeVerifyToken(token: string): Promise<string | null> {
  const row = await getPrisma().emailVerifyToken.findUnique({ where: { token } })
  if (!row || row.expiresAt < new Date()) return null
  await getPrisma().$transaction([
    getPrisma().emailVerifyToken.delete({ where: { token } }),
    getPrisma().customer.update({ where: { id: row.customerId }, data: { emailVerified: true } }),
  ])
  return row.customerId
}

// ---- password reset ----

export async function createResetToken(customerId: string): Promise<string> {
  await getPrisma().passwordResetToken.deleteMany({ where: { customerId } })
  const token = randomBytes(32).toString('hex')
  const expiresAt = new Date(Date.now() + RESET_HOURS * 60 * 60 * 1000)
  await getPrisma().passwordResetToken.create({
    data: { id: randomBytes(8).toString('hex'), token, customerId, expiresAt },
  })
  return token
}

export async function consumeResetToken(token: string, newPassword: string): Promise<boolean> {
  const row = await getPrisma().passwordResetToken.findUnique({ where: { token } })
  if (!row || row.expiresAt < new Date() || row.usedAt) return false
  const passwordHash = await hashPassword(newPassword)
  await getPrisma().$transaction([
    getPrisma().passwordResetToken.update({ where: { token }, data: { usedAt: new Date() } }),
    getPrisma().customer.update({ where: { id: row.customerId }, data: { passwordHash } }),
    getPrisma().customerSession.deleteMany({ where: { customerId: row.customerId } }),
  ])
  return true
}

// ---- cookie helpers ----

export function sessionCookieValue(token: string): string {
  const maxAge = SESSION_DAYS * 24 * 60 * 60
  const secure = process.env.NODE_ENV === 'production' ? '; Secure' : ''
  return `${SESSION_COOKIE}=${token}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${maxAge}${secure}`
}

export function clearSessionCookie(): string {
  return `${SESSION_COOKIE}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0`
}

export function getTokenFromCookie(cookieHeader: string | null): string {
  if (!cookieHeader) return ''
  const match = cookieHeader.match(new RegExp(`(?:^|;\\s*)${SESSION_COOKIE}=([^;]+)`))
  return match?.[1] ?? ''
}
