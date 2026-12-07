import { claimCodeMatches, claimEmail, CLAIM_CODE_TTL_MS, hashClaimCode, newClaimCode } from './claim-code'
import { deliverableEmail, linkVerifiedOrders, upsertClerkUser } from './sync'
import type { ClerkProfile } from './clerk-event'
import { getPrisma } from '@/lib/tickets/db'
import { consumeRateLimit } from '@/lib/tickets/rate-limit'

export type ClaimSender = (message: { to: string; subject: string; text: string }) => Promise<'sent' | 'skipped'>

export type ClaimResult =
  | { ok: true; status: 'attached' | 'already_yours' | 'code_sent' | 'confirmed' }
  | { ok: false; status: number; error: 'not_found' | 'owned_by_other' | 'invalid_code' | 'mail_unavailable' | 'rate_limited'; retryAt?: Date }

export async function startClaim(input: {
  profile: ClerkProfile
  orderNumber: string
  send: ClaimSender
  now?: Date
}): Promise<ClaimResult> {
  const limited = await consumeRateLimit({
    route: 'POST /api/customer/claim',
    subject: input.profile.clerkUserId,
    limit: 5,
    windowMs: 10 * 60 * 1000,
    now: input.now,
  })
  if (!limited.allowed) {
    return { ok: false, status: 429, error: 'rate_limited', retryAt: limited.retryAt }
  }
  const order = await findOrder(input.orderNumber)
  if (!order) return { ok: false, status: 400, error: 'not_found' }
  const customerId = await upsertClerkUser(input.profile)
  if (ownedByViewer(order, input.profile.clerkUserId, customerId)) {
    return { ok: true, status: 'already_yours' }
  }
  if (ownedBySomeoneElse(order, input.profile.clerkUserId, customerId)) {
    return { ok: false, status: 400, error: 'owned_by_other' }
  }
  const verifiedEmail = input.profile.primaryEmailVerified ? input.profile.primaryEmail : null
  if (verifiedEmail && emailsMatch(order.email, verifiedEmail)) {
    await linkVerifiedOrders(customerId, input.profile.clerkUserId, verifiedEmail)
    return { ok: true, status: 'attached' }
  }
  const code = newClaimCode()
  const message = claimEmail(order.publicNumber, code)
  const sent = await input.send({ to: order.email, ...message })
  if (sent !== 'sent') return { ok: false, status: 503, error: 'mail_unavailable' }
  const now = input.now ?? new Date()
  const prisma = getPrisma()
  await prisma.orderClaimCode.updateMany({
    where: { orderId: order.id, usedAt: null },
    data: { expiresAt: now },
  })
  await prisma.orderClaimCode.create({
    data: {
      orderId: order.id,
      codeHash: hashClaimCode(order.id, code),
      expiresAt: new Date(now.getTime() + CLAIM_CODE_TTL_MS),
    },
  })
  return { ok: true, status: 'code_sent' }
}

export async function confirmClaim(input: {
  profile: ClerkProfile
  orderNumber: string
  code: string
  now?: Date
}): Promise<ClaimResult> {
  const order = await findOrder(input.orderNumber)
  if (!order) return { ok: false, status: 400, error: 'not_found' }
  const customerId = await upsertClerkUser(input.profile)
  if (ownedByViewer(order, input.profile.clerkUserId, customerId)) {
    return { ok: true, status: 'already_yours' }
  }
  if (ownedBySomeoneElse(order, input.profile.clerkUserId, customerId)) {
    return { ok: false, status: 400, error: 'owned_by_other' }
  }
  const now = input.now ?? new Date()
  const codes = await getPrisma().orderClaimCode.findMany({
    where: { orderId: order.id, usedAt: null, expiresAt: { gt: now } },
    orderBy: { createdAt: 'desc' },
    take: 5,
  })
  const match = codes.find((row) => claimCodeMatches(order.id, input.code.trim(), row.codeHash))
  if (!match) return { ok: false, status: 400, error: 'invalid_code' }
  await getPrisma().orderClaimCode.update({
    where: { id: match.id },
    data: { usedAt: now },
  })
  await getPrisma().order.update({
    where: { id: order.id },
    data: { clerkUserId: input.profile.clerkUserId, customerId },
  })
  return { ok: true, status: 'confirmed' }
}

export async function sendClaimCodeWithBrevo(message: { to: string; subject: string; text: string }): Promise<'sent' | 'skipped'> {
  const apiKey = process.env.BREVO_API_KEY
  const sender = process.env.BREVO_TICKETS_SENDER_EMAIL
  if (!apiKey || !sender || !deliverableEmail(message.to)) {
    console.error(JSON.stringify({ level: 'error', msg: 'claim_code_email_skipped', reason: 'missing_brevo_sender' }))
    return 'skipped'
  }
  try {
    const response = await fetch('https://api.brevo.com/v3/smtp/email', {
      method: 'POST',
      headers: {
        accept: 'application/json',
        'content-type': 'application/json',
        'api-key': apiKey,
      },
      body: JSON.stringify({
        sender: { name: 'LoveNRnB Tickets', email: sender },
        to: [{ email: message.to }],
        subject: message.subject,
        textContent: message.text,
      }),
    })
    if (!response.ok) {
      const detail = await response.text().catch(() => '')
      console.error(JSON.stringify({
        level: 'error',
        msg: 'claim_code_email_failed',
        status: response.status,
        detail: detail.slice(0, 300),
      }))
      return 'skipped'
    }
    return 'sent'
  } catch (error) {
    console.error(JSON.stringify({
      level: 'error',
      msg: 'claim_code_email_failed',
      error: error instanceof Error ? error.message : 'claim email failed',
    }))
    return 'skipped'
  }
}

async function findOrder(orderNumber: string) {
  const publicNumber = orderNumber.trim()
  if (!publicNumber || publicNumber.length > 40) return null
  return getPrisma().order.findUnique({
    where: { publicNumber },
    select: { id: true, publicNumber: true, email: true, clerkUserId: true, customerId: true },
  })
}

function ownedByViewer(
  order: { clerkUserId: string | null; customerId: string | null },
  clerkUserId: string,
  customerId: string,
): boolean {
  return order.clerkUserId === clerkUserId || order.customerId === customerId
}

function ownedBySomeoneElse(
  order: { clerkUserId: string | null; customerId: string | null },
  clerkUserId: string,
  customerId: string,
): boolean {
  if (order.clerkUserId && order.clerkUserId !== clerkUserId) return true
  if (order.customerId && order.customerId !== customerId) return true
  return false
}

function emailsMatch(orderEmail: string, verifiedEmail: string): boolean {
  return orderEmail.trim().toLowerCase() === verifiedEmail.trim().toLowerCase()
}
