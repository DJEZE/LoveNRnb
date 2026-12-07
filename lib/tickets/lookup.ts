import {
  ACCESS_CODE_TTL_MS,
  ACCESS_SESSION_TTL_MS,
  LOOKUP_MESSAGE,
  hashAccessSecret,
  hashToken,
  newAccessCode,
  newAccessToken,
  newSecretSalt,
  normalizeEmail,
  secretMatches,
} from './access-code'
import { buildLookupEmail } from './access-email'
import type { AccessSender } from './access-mail'
import { getPrisma } from './db'
import { consumeRateLimit } from './rate-limit'
import { recordTicketAudit } from './ticket-audit'

const LOOKUP_LIMIT = 5
const LOOKUP_WINDOW_MS = 15 * 60 * 1000
const VERIFY_LIMIT = 8

export type LookupResult = { status: 200; message: typeof LOOKUP_MESSAGE }

/**
 * Email is the only thing we act on. An order number is ignored, so it can
 * never be used as a credential and the response stays the same either way.
 */
export async function requestTicketLookup(input: {
  email: string
  orderNumber?: string | null
  ip: string
  origin: string
  send: AccessSender
  now?: Date
}): Promise<LookupResult> {
  const now = input.now ?? new Date()
  const ip = input.ip || 'unknown'
  const email = normalizeEmail(input.email)
  const neutral = (): LookupResult => ({ status: 200, message: LOOKUP_MESSAGE })
  if (input.orderNumber?.trim()) {
    await recordTicketAudit({ action: 'lookup', email, ip, outcome: 'order_number_ignored' })
  }
  if (!email) {
    await recordTicketAudit({ action: 'lookup', email: input.email, ip, outcome: 'invalid_email' })
    return neutral()
  }

  const [byEmail, byIp] = await Promise.all([
    consumeRateLimit({
      route: 'POST /api/tickets/lookup',
      subject: `email:${email}`,
      limit: LOOKUP_LIMIT,
      windowMs: LOOKUP_WINDOW_MS,
      now,
    }),
    consumeRateLimit({
      route: 'POST /api/tickets/lookup',
      subject: `ip:${ip}`,
      limit: 30,
      windowMs: LOOKUP_WINDOW_MS,
      now,
    }),
  ])
  if (!byEmail.allowed || !byIp.allowed) {
    await recordTicketAudit({ action: 'lookup', email, ip, outcome: 'rate_limited' })
    return neutral()
  }

  const ticket = await getPrisma().ticket.findFirst({
    where: {
      ownerEmail: { equals: email, mode: 'insensitive' },
      status: { in: ['issued', 'checked_in'] },
    },
    select: { id: true },
  })
  if (!ticket) {
    await recordTicketAudit({ action: 'lookup', email, ip, outcome: 'none' })
    return neutral()
  }

  const code = newAccessCode()
  const token = newAccessToken()
  const salt = newSecretSalt()
  const prisma = getPrisma()
  await prisma.ticketAccessCode.updateMany({
    where: { email, usedAt: null },
    data: { expiresAt: now },
  })
  await prisma.ticketAccessCode.create({
    data: {
      email,
      codeHash: hashAccessSecret(salt, code),
      codeSalt: salt,
      tokenHash: hashToken(token),
      expiresAt: new Date(now.getTime() + ACCESS_CODE_TTL_MS),
    },
  })
  const message = buildLookupEmail({ origin: input.origin, code, token })
  try {
    await input.send({ to: email, ...message })
    await recordTicketAudit({ action: 'lookup', email, ip, outcome: 'sent' })
  } catch (error) {
    console.error(JSON.stringify({
      level: 'error',
      msg: 'ticket_lookup_email_failed',
      error: error instanceof Error ? error.message : 'lookup email failed',
    }))
    await recordTicketAudit({ action: 'lookup', email, ip, outcome: 'send_failed' })
  }
  return neutral()
}

export type VerifyResult =
  | { ok: true; email: string; sessionToken: string }
  | { ok: false }

export async function verifyTicketAccess(input: {
  email?: string | null
  code?: string | null
  token?: string | null
  ip: string
  now?: Date
}): Promise<VerifyResult> {
  const now = input.now ?? new Date()
  const ip = input.ip || 'unknown'
  const email = normalizeEmail(input.email)
  const code = input.code?.trim() ?? ''
  const token = input.token?.trim() ?? ''
  const limited = await verifyLimited(email, ip, now)
  if (limited) {
    await recordTicketAudit({ action: 'verify', email, ip, outcome: 'rate_limited' })
    return { ok: false }
  }

  const prisma = getPrisma()
  if (token) {
    const row = await prisma.ticketAccessCode.findUnique({ where: { tokenHash: hashToken(token) } })
    return consumeCode(row, now, ip, 'token')
  }
  if (!email || !/^\d{6}$/.test(code)) {
    await recordTicketAudit({ action: 'verify', email, ip, outcome: 'mismatch' })
    return { ok: false }
  }
  const rows = await prisma.ticketAccessCode.findMany({
    where: { email },
    orderBy: { createdAt: 'desc' },
    take: 5,
  })
  const row = rows.find((candidate) => secretMatches(candidate.codeSalt, code, candidate.codeHash)) ?? null
  return consumeCode(row, now, ip, 'code')
}

async function consumeCode(
  row: { id: string; email: string; expiresAt: Date; usedAt: Date | null } | null,
  now: Date,
  ip: string,
  via: 'code' | 'token',
): Promise<VerifyResult> {
  if (!row) {
    await recordTicketAudit({ action: 'verify', ip, outcome: 'mismatch' })
    return { ok: false }
  }
  if (row.usedAt) {
    await recordTicketAudit({ action: 'verify', email: row.email, ip, outcome: 'reused' })
    return { ok: false }
  }
  if (row.expiresAt.getTime() <= now.getTime()) {
    await recordTicketAudit({ action: 'verify', email: row.email, ip, outcome: 'expired' })
    return { ok: false }
  }
  const claimed = await getPrisma().ticketAccessCode.updateMany({
    where: { id: row.id, usedAt: null, expiresAt: { gt: now } },
    data: { usedAt: now },
  })
  if (claimed.count !== 1) {
    await recordTicketAudit({ action: 'verify', email: row.email, ip, outcome: 'reused' })
    return { ok: false }
  }
  const sessionToken = await createAccessSession(row.email, now)
  await recordTicketAudit({ action: 'verify', email: row.email, ip, outcome: via })
  return { ok: true, email: row.email, sessionToken }
}

export async function createAccessSession(email: string, now = new Date()): Promise<string> {
  const sessionToken = newAccessToken()
  await getPrisma().ticketAccessSession.create({
    data: {
      email,
      tokenHash: hashToken(sessionToken),
      expiresAt: new Date(now.getTime() + ACCESS_SESSION_TTL_MS),
    },
  })
  return sessionToken
}

export async function readAccessSession(
  token: string | null | undefined,
  now = new Date(),
): Promise<{ email: string } | null> {
  const value = token?.trim() ?? ''
  if (!value) return null
  const row = await getPrisma().ticketAccessSession.findUnique({ where: { tokenHash: hashToken(value) } })
  if (!row || row.expiresAt.getTime() <= now.getTime()) return null
  return { email: row.email }
}

async function verifyLimited(email: string | null, ip: string, now: Date): Promise<boolean> {
  const checks = [
    consumeRateLimit({
      route: 'POST /api/tickets/lookup/verify',
      subject: `ip:${ip}`,
      limit: 30,
      windowMs: LOOKUP_WINDOW_MS,
      now,
    }),
  ]
  if (email) {
    checks.push(consumeRateLimit({
      route: 'POST /api/tickets/lookup/verify',
      subject: `email:${email}`,
      limit: VERIFY_LIMIT,
      windowMs: LOOKUP_WINDOW_MS,
      now,
    }))
  }
  const results = await Promise.all(checks)
  return results.some((result) => !result.allowed)
}
