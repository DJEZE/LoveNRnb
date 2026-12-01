import QRCode from 'qrcode'
import {
  ConfigError,
  EMAIL_BACKOFF_MS,
  EMAIL_FAILURE_COUNTER,
  EMAIL_MAX_ATTEMPTS,
  SAMPLE_BANNER,
  SUPPORT_EMAIL,
  requireEnv,
  siteOrigin,
} from './config'
import { bumpCounter, getPrisma } from './db'
import { escapeHtml, formatCents, formatWhen } from './money'
import { loadSigningKeys, signTicketToken } from './qr'
import { googleWalletSaveUrl, type WalletOrder } from './wallet'

export type OutboundEmail = {
  to: string
  subject: string
  html: string
  text: string
  attachments: { name: string; content: Buffer }[]
}

export type EmailSender = (message: OutboundEmail) => Promise<{ providerMessageId?: string }>

type LoadedOrder = Omit<WalletOrder, 'tickets'> & {
  id: string
  name: string
  totalCents: number
  failureReason: string | null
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
      to: [{ email: message.to }],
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
  const when = formatWhen(order.event.doorsAt, order.event.venue.timezone)
  const lines: string[] = []
  const htmlTickets: string[] = []
  const attachments: OutboundEmail['attachments'] = []
  const issued = order.tickets.filter((ticket) => ticket.status === 'issued')

  for (let index = 0; index < issued.length; index += 1) {
    const ticket = issued[index]
    const token = signTicketToken({
      tid: ticket.id,
      eid: ticket.eventId,
      v: ticket.tokenVersion,
      kid: keys.kid,
    }, keys)
    const passUrl = `${origin}/pass/${token}`
    const filename = `ticket-${index + 1}.png`
    const png = await QRCode.toBuffer(token, { type: 'png', width: 320, margin: 1, errorCorrectionLevel: 'M' })
    attachments.push({ name: filename, content: png })
    lines.push(`${index + 1}. ${ticket.ticketType.name} — open the QR at ${passUrl}`)
    htmlTickets.push(
      `<p style="margin:0 0 8px;color:#fff">${index + 1}. ${escapeHtml(ticket.ticketType.name)}</p>`
      + `<p style="margin:0 0 16px"><a href="${escapeHtml(passUrl)}" style="color:#fff">View ticket ${index + 1}</a> (QR attached as ${filename})</p>`,
    )
  }

  const walletUrl = await googleWalletSaveUrl(order, issued)
  const walletText = walletUrl
    ? `Google Wallet (demo pass): ${walletUrl}`
    : 'Google Wallet pass coming soon.'
  const walletHtml = walletUrl
    ? `<p style="margin:0 0 12px"><a href="${escapeHtml(walletUrl)}" style="color:#fff">Add to Google Wallet</a> (demo pass)</p>`
    : '<p style="margin:0 0 12px;color:#fff">Google Wallet pass coming soon.</p>'
  const sample = order.event.isSample
    ? `${SAMPLE_BANNER}\n\n`
    : ''
  const sampleHtml = order.event.isSample
    ? `<p style="margin:0 0 16px;padding:12px;background:#fff;color:#000;font-weight:700">${escapeHtml(SAMPLE_BANNER)}</p>`
    : ''
  const place = `${order.event.venue.name}, ${order.event.venue.address}, ${order.event.venue.city}, ${order.event.venue.state}`

  const text = [
    sample.trimEnd(),
    `Order ${order.publicNumber}`,
    order.event.name,
    place,
    `Doors ${when}`,
    `Age: ${order.event.agePolicy}`,
    `Paid ${formatCents(order.totalCents)} all-in.`,
    '',
    'Tickets:',
    ...lines,
    '',
    walletText,
    'Apple Wallet is not available in this preview.',
    '',
    `Transfers are not open yet. Email ${SUPPORT_EMAIL} if you need help.`,
    '',
    'LoveNRnB, Houston, TX',
    'This message is your ticket receipt. It is not a newsletter.',
  ].filter((line) => line !== undefined).join('\n')

  const html = `
    <div style="background:#000;color:#fff;padding:32px;font-family:sans-serif">
      ${sampleHtml}
      <p style="margin:0 0 8px;letter-spacing:0.12em;text-transform:uppercase;font-size:12px">LoveNRnB Tickets</p>
      <h1 style="margin:0 0 8px;font-size:28px">Order ${escapeHtml(order.publicNumber)}</h1>
      <p style="margin:0 0 4px">${escapeHtml(order.event.name)}</p>
      <p style="margin:0 0 4px">${escapeHtml(place)}</p>
      <p style="margin:0 0 4px">Doors ${escapeHtml(when)}</p>
      <p style="margin:0 0 16px">Age: ${escapeHtml(order.event.agePolicy)}</p>
      <p style="margin:0 0 16px">Paid ${escapeHtml(formatCents(order.totalCents))} all-in.</p>
      ${htmlTickets.join('')}
      ${walletHtml}
      <p style="margin:0 0 12px;color:#fff">Apple Wallet is not available in this preview.</p>
      <p style="margin:0 0 12px;color:#fff">Transfers are not open yet. Email ${escapeHtml(SUPPORT_EMAIL)} if you need help.</p>
      <p style="margin:24px 0 0;color:#bbb;font-size:12px">LoveNRnB, Houston, TX<br>This message is your ticket receipt. It is not a newsletter.</p>
    </div>`

  return {
    to: order.email,
    subject: `Your tickets for ${order.event.name} (${order.publicNumber})`,
    html,
    text,
    attachments,
  }
}

async function renderApology(order: LoadedOrder): Promise<OutboundEmail> {
  const when = formatWhen(order.event.doorsAt, order.event.venue.timezone)
  const text = [
    `Order ${order.publicNumber}`,
    '',
    `We could not issue tickets for ${order.event.name}.`,
    'The seats sold out while the payment was confirming. The charge is being refunded to the same card.',
    '',
    `${order.event.venue.name}`,
    `Doors ${when}`,
    `Amount ${formatCents(order.totalCents)}`,
    '',
    `Email ${SUPPORT_EMAIL} if the refund does not appear.`,
    '',
    'LoveNRnB, Houston, TX',
  ].join('\n')
  const html = `
    <div style="background:#000;color:#fff;padding:32px;font-family:sans-serif">
      <h1 style="margin:0 0 12px;font-size:28px">Your payment is being refunded</h1>
      <p style="margin:0 0 12px">Order ${escapeHtml(order.publicNumber)}. We could not issue tickets for ${escapeHtml(order.event.name)}. The seats sold out while the payment was confirming. The charge is being refunded to the same card.</p>
      <p style="margin:0 0 12px">${escapeHtml(formatCents(order.totalCents))} · Doors ${escapeHtml(when)}</p>
      <p style="margin:0">Email ${escapeHtml(SUPPORT_EMAIL)} if the refund does not appear.</p>
      <p style="margin:24px 0 0;color:#bbb;font-size:12px">LoveNRnB, Houston, TX</p>
    </div>`
  return {
    to: order.email,
    subject: `Refund for ${order.event.name} (${order.publicNumber})`,
    html,
    text,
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
