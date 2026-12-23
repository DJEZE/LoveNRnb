import {
  ConfigError,
  EMAIL_BACKOFF_MS,
  EMAIL_FAILURE_COUNTER,
  EMAIL_MAX_ATTEMPTS,
  requireEnv,
  siteOrigin,
} from './config'
import { bumpCounter, getPrisma } from './db'
import { buildApologyEmail, buildTicketEmail, orderReceiptLines } from './email-template'
import { eventHidesAddress } from './event-display'
import { loadSigningKeys, signTicketToken } from './qr'
import { ticketQrPng, ticketQrUrl } from './qr-image'
import { googleWalletSaveUrl, type WalletOrder } from './wallet'
import { entryLabelsForTickets, withEntryLabel } from './type-scan-window'
import { hostedByForEvent } from '@/lib/hosts/store'
import { applePassConfigured, buildApplePassToken } from './apple-pass'

export type OutboundEmail = {
  to: string
  subject: string
  html: string
  text: string
  attachments: { name: string; content: Buffer }[]
}

export type EmailSender = (message: OutboundEmail) => Promise<{ providerMessageId?: string }>

type LoadedOrder = Omit<WalletOrder, 'tickets' | 'event'> & {
  id: string
  name: string
  phone: string | null
  buyerPhone: string | null
  totalCents: number
  faceCents: number
  buyerFeeCents: number
  discountCents: number
  failureReason: string | null
  event: WalletOrder['event'] & { endsAt: Date | null }
  items: {
    quantity: number
    lineTotalCents: number
    ticketType: { name: string; currency: string }
  }[]
  tickets: {
    id: string
    eventId: string
    ownerName: string
    tokenVersion: number
    status: string
    ticketType: { name: string }
  }[]
}

async function loadOrder(orderId: string): Promise<LoadedOrder> {
  const order = await getPrisma().order.findUnique({
    where: { id: orderId },
    include: {
      event: { include: { venue: true } },
      items: { include: { ticketType: true }, orderBy: { id: 'asc' } },
      tickets: { include: { ticketType: true }, orderBy: { id: 'asc' } },
    },
  })
  if (!order) throw new Error(`Order ${orderId} does not exist`)
  return order
}

export async function brevoSender(message: OutboundEmail): Promise<{ providerMessageId?: string }> {
  const apiKey = requireEnv('BREVO_API_KEY')
  const senderEmail = requireEnv('BREVO_TICKETS_SENDER_EMAIL')
  const response = await fetch('https://api.brevo.com/v3/smtp/email', {
    method: 'POST',
    headers: {
      accept: 'application/json',
      'content-type': 'application/json',
      'api-key': apiKey,
    },
    body: JSON.stringify({
      sender: { name: 'LoveNRnB Tickets', email: senderEmail },
      replyTo: { email: 'tickets@lovenrnb.com', name: 'LoveNRnB Tickets' },
      to: [{ email: message.to }],
      bcc: [{ email: 'tickets@lovenrnb.com', name: 'LoveNRnB Tickets' }],
      subject: message.subject,
      htmlContent: message.html,
      textContent: message.text,
      attachment: message.attachments.map((file) => ({
        name: file.name,
        content: file.content.toString('base64'),
      })),
    }),
  })
  if (!response.ok) {
    const body = await response.text()
    throw new Error(`Brevo ticket email failed (${response.status}): ${body.slice(0, 300)}`)
  }
  const json = await response.json().catch(() => ({})) as { messageId?: string }
  return { providerMessageId: json.messageId }
}

async function renderTickets(order: LoadedOrder): Promise<OutboundEmail> {
  const keys = loadSigningKeys()
  const origin = siteOrigin()
  const attachments: OutboundEmail['attachments'] = []
  const issued = order.tickets.filter((ticket) => ticket.status === 'issued')
  const cards = []
  const labels = await entryLabelsForTickets(getPrisma(), issued.map((ticket) => ticket.id), order.event.venue?.timezone)

  for (let index = 0; index < issued.length; index += 1) {
    const ticket = issued[index]
    const token = signTicketToken({
      tid: ticket.id,
      eid: ticket.eventId,
      v: ticket.tokenVersion,
      kid: keys.kid,
    }, keys)
    const filename = `ticket-${index + 1}.png`
    attachments.push({ name: filename, content: await ticketQrPng(token) })
    cards.push({
      ticketTypeName: withEntryLabel(ticket.ticketType.name, labels.get(ticket.id)),
      holderName: ticket.ownerName,
      passUrl: `${origin}/pass/${encodeURIComponent(token)}`,
      qrSrc: ticketQrUrl(origin, token),
      attachmentName: filename,
    })
  }

  const walletUrl = await googleWalletSaveUrl(order, issued)
  // Apple Pass URL uses the first issued ticket's token (each ticket has its own pass page)
  const firstToken = issued.length > 0
    ? buildApplePassToken({ id: issued[0].id, eventId: issued[0].eventId, tokenVersion: issued[0].tokenVersion, status: issued[0].status })
    : null
  const applePassUrl = firstToken && applePassConfigured()
    ? `${origin}/api/tickets/apple-pass/${encodeURIComponent(firstToken)}`
    : null
  const currency = order.items.find((item) => item.ticketType.currency)?.ticketType.currency ?? 'usd'
  const hostedBy = await hostedByForEvent(order.event.id, (order.event as { brand?: string }).brand).catch(() => null)
  const message = buildTicketEmail({
    origin,
    hostedBy,
    publicNumber: order.publicNumber,
    eventName: order.event.name,
    eventSlug: order.event.slug,
    isSample: order.event.isSample,
    agePolicy: order.event.agePolicy,
    startsAt: order.event.startsAt,
    doorsAt: order.event.doorsAt,
    endsAt: order.event.endsAt,
    venue: order.event.venue,
    hideAddress: eventHidesAddress(order.event),
    heroImageUrl: order.event.heroImageUrl,
    currency,
    lines: orderReceiptLines(order),
    totalCents: order.totalCents,
    tickets: cards,
    walletUrl,
    applePassUrl,
    buyer: {
      name: order.name,
      email: order.email,
      phone: order.buyerPhone || order.phone,
    },
  })
  attachments.push({ name: message.icsFilename, content: Buffer.from(message.ics, 'utf8') })

  return {
    to: order.email,
    subject: message.subject,
    html: message.html,
    text: message.text,
    attachments,
  }
}

async function renderApology(order: LoadedOrder): Promise<OutboundEmail> {
  const currency = order.items.find((item) => item.ticketType.currency)?.ticketType.currency ?? 'usd'
  const message = buildApologyEmail({
    origin: siteOrigin(),
    publicNumber: order.publicNumber,
    eventName: order.event.name,
    isSample: order.event.isSample,
    doorsAt: order.event.doorsAt,
    venue: order.event.venue,
    hideAddress: eventHidesAddress(order.event),
    heroImageUrl: order.event.heroImageUrl,
    totalCents: order.totalCents,
    currency,
  })
  return {
    to: order.email,
    subject: message.subject,
    html: message.html,
    text: message.text,
    attachments: [],
  }
}

export async function deliverTicketEmail(
  emailId: string,
  sender: EmailSender = brevoSender,
  opts?: { force?: boolean },
): Promise<{ action: 'missing' | 'skip' | 'sent' | 'failed'; error?: string }> {
  const prisma = getPrisma()
  const gate = await prisma.$transaction(async (tx) => {
    const rows = await tx.$queryRaw<{
      id: string
      status: 'pending' | 'sending' | 'sent' | 'failed'
      attempts: number
      next_attempt_at: Date
      updated_at: Date
      kind: 'tickets' | 'apology'
      order_id: string
    }[]>`
      SELECT id, status::text AS status, attempts, next_attempt_at, updated_at, kind::text AS kind, order_id
      FROM ticket_emails
      WHERE id = ${emailId}
      FOR UPDATE
    `
    const row = rows[0]
    if (!row) return { action: 'missing' as const }
    const now = Date.now()
    const nextAt = new Date(row.next_attempt_at).getTime()
    const updatedAt = new Date(row.updated_at).getTime()
    const staleSending = row.status === 'sending' && now - updatedAt > 10 * 60 * 1000
    const due = (row.status === 'pending' && (row.attempts === 0 || nextAt <= now + 5000))
      || (row.status === 'failed' && nextAt <= now && row.attempts < EMAIL_MAX_ATTEMPTS)
    if (!opts?.force && !due && !staleSending) {
      return { action: 'skip' as const }
    }
    const attempts = row.attempts + 1
    await tx.ticketEmail.update({
      where: { id: emailId },
      data: { status: 'sending', attempts },
    })
    return { action: 'send' as const, attempts, kind: row.kind, orderId: row.order_id }
  })

  if (gate.action !== 'send') return { action: gate.action }

  try {
    const order = await loadOrder(gate.orderId)
    const message = gate.kind === 'apology' ? await renderApology(order) : await renderTickets(order)
    const result = await sender(message)
    await prisma.ticketEmail.update({
      where: { id: emailId },
      data: {
        status: 'sent',
        sentAt: new Date(),
        lastError: null,
        providerMessageId: result.providerMessageId ?? null,
      },
    })
    return { action: 'sent' }
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Email send failed'
    const delay = EMAIL_BACKOFF_MS[Math.min(gate.attempts - 1, EMAIL_BACKOFF_MS.length - 1)]
    await prisma.ticketEmail.update({
      where: { id: emailId },
      data: {
        status: gate.attempts >= EMAIL_MAX_ATTEMPTS ? 'failed' : 'pending',
        lastError: message.slice(0, 500),
        nextAttemptAt: new Date(Date.now() + delay),
      },
    })
    await bumpCounter(EMAIL_FAILURE_COUNTER, {
      msg: 'ticket_email_failed',
      emailId,
      orderId: gate.orderId,
      attempts: gate.attempts,
      error: message.slice(0, 300),
    })
    if (error instanceof ConfigError) throw error
    return { action: 'failed', error: message }
  }
}

export async function ensureTicketEmail(orderId: string, kind: 'tickets' | 'apology', sender: EmailSender = brevoSender) {
  const prisma = getPrisma()
  const existing = await prisma.ticketEmail.findFirst({
    where: { orderId, kind },
    orderBy: { createdAt: 'asc' },
  })
  const email = existing ?? await prisma.ticketEmail.create({
    data: { orderId, kind, status: 'pending', nextAttemptAt: new Date() },
  })
  return deliverTicketEmail(email.id, sender)
}

export async function retryDueTicketEmails(sender: EmailSender = brevoSender, limit = 20) {
  const due = await getPrisma().ticketEmail.findMany({
    where: {
      OR: [
        { status: 'pending', nextAttemptAt: { lte: new Date() } },
        { status: 'failed', attempts: { lt: EMAIL_MAX_ATTEMPTS }, nextAttemptAt: { lte: new Date() } },
        { status: 'sending', updatedAt: { lt: new Date(Date.now() - 10 * 60 * 1000) } },
      ],
    },
    orderBy: { nextAttemptAt: 'asc' },
    take: limit,
    select: { id: true },
  })
  const results = []
  for (const email of due) {
    results.push({ id: email.id, ...(await deliverTicketEmail(email.id, sender)) })
  }
  return results
}

export async function resendTicketEmail(publicNumber: string, sender: EmailSender = brevoSender) {
  const order = await getPrisma().order.findUnique({ where: { publicNumber } })
  if (!order) throw new ConfigError(`No ticket order ${publicNumber}`)
  const kind = order.failureReason === 'sold_out_at_payment' ? 'apology' : 'tickets'
  const existing = await getPrisma().ticketEmail.findFirst({
    where: { orderId: order.id, kind },
    orderBy: { createdAt: 'asc' },
  })
  const email = existing ?? await getPrisma().ticketEmail.create({
    data: { orderId: order.id, kind, status: 'pending', nextAttemptAt: new Date() },
  })
  if (existing) {
    await getPrisma().ticketEmail.update({
      where: { id: email.id },
      data: { status: 'pending', nextAttemptAt: new Date(), lastError: null },
    })
  }
  return deliverTicketEmail(email.id, sender, { force: true })
}
