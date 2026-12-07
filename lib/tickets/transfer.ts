import { siteOrigin } from './config'
import {
  TRANSFER_TTL_MS,
  emailsMatch,
  hashAccessSecret,
  hashToken,
  newAccessCode,
  newAccessToken,
  newSecretSalt,
  normalizeEmail,
  secretMatches,
} from './access-code'
import { buildTransferNoticeEmail, buildTransferOfferEmail } from './access-email'
import type { AccessSender } from './access-mail'
import { createAccessSession } from './lookup'
import { getPrisma } from './db'
import { loadSigningKeys, signTicketToken } from './qr'
import { consumeRateLimit } from './rate-limit'
import { recordTicketAudit } from './ticket-audit'

export type TransferFailure = 'forbidden' | 'not_transferable' | 'invalid_email' | 'rate_limited' | 'mail_unavailable'

export async function startTransfer(input: {
  ticketId: string
  toEmail: string
  actorEmail: string | null
  actorVerified: boolean
  ip: string
  origin: string
  send: AccessSender
  now?: Date
}): Promise<{ ok: true } | { ok: false; error: TransferFailure }> {
  const now = input.now ?? new Date()
  const actor = normalizeEmail(input.actorEmail)
  const recipient = normalizeEmail(input.toEmail)
  if (!input.actorVerified || !actor) {
    await recordTicketAudit({ action: 'transfer_start', email: input.actorEmail, ip: input.ip, outcome: 'forbidden' })
    return { ok: false, error: 'forbidden' }
  }
  if (!recipient || recipient === actor) {
    await recordTicketAudit({ action: 'transfer_start', email: actor, ip: input.ip, outcome: 'invalid_email' })
    return { ok: false, error: 'invalid_email' }
  }
  const [byEmail, byIp] = await Promise.all([
    consumeRateLimit({
      route: 'POST /api/tickets/transfer',
      subject: `email:${actor}`,
      limit: 5,
      windowMs: 60 * 60 * 1000,
      now,
    }),
    consumeRateLimit({
      route: 'POST /api/tickets/transfer',
      subject: `ip:${input.ip || 'unknown'}`,
      limit: 20,
      windowMs: 60 * 60 * 1000,
      now,
    }),
  ])
  if (!byEmail.allowed || !byIp.allowed) {
    await recordTicketAudit({ action: 'transfer_start', email: actor, ip: input.ip, outcome: 'rate_limited' })
    return { ok: false, error: 'rate_limited' }
  }

  const prisma = getPrisma()
  const ticket = await prisma.ticket.findUnique({
    where: { id: input.ticketId },
    include: {
      event: { select: { name: true, startsAt: true } },
      ticketType: { select: { name: true } },
    },
  })
  if (!ticket || !emailsMatch(ticket.ownerEmail, actor) || !transferable(ticket, now)) {
    await recordTicketAudit({ action: 'transfer_start', email: actor, ip: input.ip, outcome: 'not_transferable' })
    return { ok: false, error: 'not_transferable' }
  }

  const code = newAccessCode()
  const token = newAccessToken()
  const salt = newSecretSalt()
  const offer = await prisma.$transaction(async (tx) => {
    await tx.ticketTransfer.updateMany({
      where: { ticketId: ticket.id, status: 'pending' },
      data: { status: 'cancelled', cancelledAt: now },
    })
    const created = await tx.ticketTransfer.create({
      data: {
        ticketId: ticket.id,
        fromEmail: actor,
        toEmail: recipient,
        status: 'pending',
        codeHash: hashAccessSecret(salt, code),
        codeSalt: salt,
        tokenHash: hashToken(token),
        expiresAt: new Date(now.getTime() + TRANSFER_TTL_MS),
      },
    })
    await tx.ticketTransferLog.create({
      data: {
        transferId: created.id,
        ticketId: ticket.id,
        fromEmail: actor,
        toEmail: recipient,
        action: 'started',
      },
    })
    return created
  })

  const recipientMail = buildTransferOfferEmail({
    origin: input.origin,
    token,
    code,
    eventName: ticket.event.name,
    ticketName: ticket.ticketType.name,
  })
  const senderMail = buildTransferNoticeEmail({
    role: 'sender-started',
    eventName: ticket.event.name,
    ticketName: ticket.ticketType.name,
    otherEmail: recipient,
  })
  try {
    await input.send({ to: recipient, ...recipientMail })
    await input.send({ to: actor, ...senderMail })
  } catch (error) {
    await prisma.ticketTransfer.updateMany({
      where: { id: offer.id, status: 'pending' },
      data: { status: 'cancelled', cancelledAt: now },
    })
    await recordTicketAudit({ action: 'transfer_start', email: actor, ip: input.ip, outcome: 'mail_unavailable' })
    console.error(JSON.stringify({
      level: 'error',
      msg: 'ticket_transfer_email_failed',
      error: error instanceof Error ? error.message : 'transfer email failed',
    }))
    return { ok: false, error: 'mail_unavailable' }
  }
  await recordTicketAudit({ action: 'transfer_start', email: actor, ip: input.ip, outcome: 'started' })
  return { ok: true }
}

export async function cancelTransfer(input: {
  ticketId: string
  actorEmail: string | null
  actorVerified: boolean
  ip: string
  send: AccessSender
  now?: Date
}): Promise<{ ok: true } | { ok: false; error: TransferFailure }> {
  const now = input.now ?? new Date()
  const actor = normalizeEmail(input.actorEmail)
  if (!input.actorVerified || !actor) return { ok: false, error: 'forbidden' }
  const prisma = getPrisma()
  const pending = await prisma.ticketTransfer.findFirst({
    where: { ticketId: input.ticketId, fromEmail: actor, status: 'pending', expiresAt: { gt: now } },
    include: {
      ticket: { include: { event: { select: { name: true } }, ticketType: { select: { name: true } } } },
    },
  })
  if (!pending) {
    await recordTicketAudit({ action: 'transfer_cancel', email: actor, ip: input.ip, outcome: 'not_transferable' })
    return { ok: false, error: 'not_transferable' }
  }
  const updated = await prisma.ticketTransfer.updateMany({
    where: { id: pending.id, status: 'pending' },
    data: { status: 'cancelled', cancelledAt: now },
  })
  if (updated.count !== 1) return { ok: false, error: 'not_transferable' }
  await prisma.ticketTransferLog.create({
    data: {
      transferId: pending.id,
      ticketId: pending.ticketId,
      fromEmail: pending.fromEmail,
      toEmail: pending.toEmail,
      action: 'cancelled',
    },
  })
  const eventName = pending.ticket.event.name
  const ticketName = pending.ticket.ticketType.name
  const senderMail = buildTransferNoticeEmail({
    role: 'sender-cancelled',
    eventName,
    ticketName,
    otherEmail: pending.toEmail,
  })
  const recipientMail = buildTransferNoticeEmail({
    role: 'recipient-cancelled',
    eventName,
    ticketName,
    otherEmail: pending.fromEmail,
  })
  await input.send({ to: pending.fromEmail, ...senderMail }).catch(() => 'skipped' as const)
  await input.send({ to: pending.toEmail, ...recipientMail }).catch(() => 'skipped' as const)
  await recordTicketAudit({ action: 'transfer_cancel', email: actor, ip: input.ip, outcome: 'cancelled' })
  return { ok: true }
}

export async function acceptTransfer(input: {
  token?: string | null
  code?: string | null
  email?: string | null
  transferId?: string | null
  clerkVerifiedEmail?: string | null
  sessionEmail?: string | null
  ip: string
  origin?: string
  send: AccessSender
  now?: Date
}): Promise<{ ok: true; email: string; sessionToken: string } | { ok: false; error: TransferFailure }> {
  const now = input.now ?? new Date()
  const loaded = await authorizeAccept(input, now)
  if (!loaded) {
    await recordTicketAudit({ action: 'transfer_accept', email: input.email ?? input.clerkVerifiedEmail, ip: input.ip, outcome: 'forbidden' })
    return { ok: false, error: 'forbidden' }
  }

  const prisma = getPrisma()
  let moved: { ticketId: string; eventId: string; version: number; fromEmail: string; toEmail: string; eventName: string; ticketName: string }
  try {
    moved = await prisma.$transaction(async (tx) => {
      const current = await tx.ticketTransfer.findUnique({ where: { id: loaded.id } })
      if (!current || current.status !== 'pending' || current.expiresAt.getTime() <= now.getTime()) {
        throw new Error('not_transferable')
      }
      const ticket = await tx.ticket.findUnique({
        where: { id: current.ticketId },
        include: {
          event: { select: { startsAt: true, name: true } },
          ticketType: { select: { name: true } },
        },
      })
      if (!ticket || !transferable(ticket, now)) throw new Error('not_transferable')
      const previous = ticket.tokenVersion
      const updated = await tx.ticket.updateMany({
        where: { id: ticket.id, status: 'issued', tokenVersion: previous, checkedInAt: null },
        data: {
          tokenVersion: { increment: 1 },
          ownerEmail: current.toEmail,
          ownerName: current.toEmail,
          ownerUserId: null,
        },
      })
      if (updated.count !== 1) throw new Error('not_transferable')
      const marked = await tx.ticketTransfer.updateMany({
        where: { id: current.id, status: 'pending' },
        data: { status: 'accepted', acceptedAt: now, previousTokenVersion: previous },
      })
      if (marked.count !== 1) throw new Error('not_transferable')
      await tx.ticketTransferLog.create({
        data: {
          transferId: current.id,
          ticketId: ticket.id,
          fromEmail: current.fromEmail,
          toEmail: current.toEmail,
          action: 'accepted',
        },
      })
      return {
        ticketId: ticket.id,
        eventId: ticket.eventId,
        version: previous + 1,
        fromEmail: current.fromEmail,
        toEmail: current.toEmail,
        eventName: ticket.event.name,
        ticketName: ticket.ticketType.name,
      }
    })
  } catch {
    await recordTicketAudit({ action: 'transfer_accept', email: loaded.toEmail, ip: input.ip, outcome: 'not_transferable' })
    return { ok: false, error: 'not_transferable' }
  }

  const origin = input.origin || safeOrigin()
  let passUrl: string | null = null
  try {
    const keys = loadSigningKeys()
    const token = signTicketToken({
      tid: moved.ticketId,
      eid: moved.eventId,
      v: moved.version,
      kid: keys.kid,
    }, keys)
    passUrl = `${origin}/pass/${encodeURIComponent(token)}`
  } catch (error) {
    console.error(JSON.stringify({
      level: 'error',
      msg: 'ticket_transfer_pass_unavailable',
      error: error instanceof Error ? error.message : 'pass link failed',
    }))
  }
  const recipientMail = buildTransferNoticeEmail({
    role: 'recipient-accepted',
    eventName: moved.eventName,
    ticketName: moved.ticketName,
    otherEmail: moved.fromEmail,
    passUrl,
  })
  const senderMail = buildTransferNoticeEmail({
    role: 'sender-accepted',
    eventName: moved.eventName,
    ticketName: moved.ticketName,
    otherEmail: moved.toEmail,
  })
  await input.send({ to: moved.toEmail, ...recipientMail }).catch(() => 'skipped' as const)
  await input.send({ to: moved.fromEmail, ...senderMail }).catch(() => 'skipped' as const)
  const sessionToken = await createAccessSession(moved.toEmail, now)
  await recordTicketAudit({ action: 'transfer_accept', email: moved.toEmail, ip: input.ip, outcome: 'accepted' })
  return { ok: true, email: moved.toEmail, sessionToken }
}

function transferable(
  ticket: { status: string; checkedInAt: Date | null; event: { startsAt: Date } },
  now: Date,
): boolean {
  if (ticket.status !== 'issued' || ticket.checkedInAt) return false
  return ticket.event.startsAt.getTime() > now.getTime()
}

async function authorizeAccept(input: {
  token?: string | null
  code?: string | null
  email?: string | null
  transferId?: string | null
  clerkVerifiedEmail?: string | null
  sessionEmail?: string | null
}, now: Date) {
  const prisma = getPrisma()
  const token = input.token?.trim() ?? ''
  if (token) {
    const row = await prisma.ticketTransfer.findUnique({ where: { tokenHash: hashToken(token) } })
    if (!row || row.status !== 'pending' || row.expiresAt.getTime() <= now.getTime()) return null
    return row
  }
  const email = normalizeEmail(input.email)
  const code = input.code?.trim() ?? ''
  if (email && /^\d{6}$/.test(code)) {
    const rows = await prisma.ticketTransfer.findMany({
      where: { toEmail: email, status: 'pending', expiresAt: { gt: now } },
      orderBy: { createdAt: 'desc' },
      take: 5,
    })
    return rows.find((row) => secretMatches(row.codeSalt, code, row.codeHash)) ?? null
  }
  const verified = [input.clerkVerifiedEmail, input.sessionEmail]
    .map((email) => normalizeEmail(email))
    .filter((email): email is string => Boolean(email))
  const transferId = input.transferId?.trim() ?? ''
  if (verified.length > 0 && transferId) {
    const row = await prisma.ticketTransfer.findUnique({ where: { id: transferId } })
    if (!row || row.status !== 'pending' || row.expiresAt.getTime() <= now.getTime()) return null
    if (!verified.some((email) => emailsMatch(row.toEmail, email))) return null
    return row
  }
  return null
}

export async function listIncomingTransfers(email: string, now = new Date()) {
  const toEmail = normalizeEmail(email)
  if (!toEmail) return []
  const rows = await getPrisma().ticketTransfer.findMany({
    where: { toEmail, status: 'pending', expiresAt: { gt: now } },
    include: {
      ticket: {
        include: {
          event: { select: { name: true } },
          ticketType: { select: { name: true } },
        },
      },
    },
    orderBy: { createdAt: 'desc' },
    take: 20,
  })
  return rows.map((row) => ({
    id: row.id,
    eventName: row.ticket.event.name,
    ticketName: row.ticket.ticketType.name,
    fromEmail: row.fromEmail,
  }))
}

function safeOrigin(): string {
  try {
    return siteOrigin()
  } catch {
    return 'http://127.0.0.1:3000'
  }
}
