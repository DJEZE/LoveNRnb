import { entryLabels, withEntryLabel } from './type-scan-window'
import QRCode from 'qrcode'
import { orderVisibleTo, type AccountViewer } from '@/lib/accounts/access'
import { getPrisma } from './db'
import type { EmailSender } from './email'
import { fulfillPaymentIntentSucceeded } from './fulfill'
import { stripePayments, type TicketPayments, type PaymentIntentResult } from './payments'
import { loadSigningKeys, signTicketToken } from './qr'
import { freeOrderClientSecret, secretsMatch } from './return-access'
import type { PaymentIntentSnapshot } from './stripe-events'
import { googleWalletSaveUrl } from './wallet'
import { applePassConfigured, buildApplePassToken } from './apple-pass'
import { siteOrigin } from './config'
import { formatChicagoDate } from './zoned-time'

export type ReturnViewer = AccountViewer | null

export type ReturnQuery = {
  paymentIntentId?: string | null
  clientSecret?: string | null
  sessionId?: string | null
}

export type ReturnResolution =
  | { state: 'ready'; orderId: string }
  | { state: 'processing'; paymentIntentId: string; clientSecret: string; sessionId: string }
  | { state: 'unauthorized' }
  | { state: 'confirming' }

export type ReturnTicketView = {
  id: string
  eventName: string
  dateLabel: string
  venueName: string
  holderName: string
  ticketTypeName: string
  orderNumber: string
  qrSvg: string | null
  walletUrl: string | null
  applePassUrl: string | null
}

export type ReturnOrderView = {
  id: string
  publicNumber: string
  email: string
  totalCents: number
  status: string
  failureReason: string | null
  eventName: string
  eventSlug: string
  isSample: boolean
  summaryDate: string
  venueLine: string
  tickets: ReturnTicketView[]
}

/** Stripe is contacted only when a paid PaymentIntent has to be read or refunded. */
export function liveTicketPayments(): TicketPayments {
  let inner: TicketPayments | null = null
  const load = () => (inner ??= stripePayments())
  return {
    createCheckoutSession: (input) => load().createCheckoutSession(input),
    createMultiCheckoutSession: (input) => load().createMultiCheckoutSession(input),
    createPaymentIntent: (input) => load().createPaymentIntent(input),
    retrievePaymentIntent: (id) => load().retrievePaymentIntent(id),
    updatePaymentIntent: (input) => load().updatePaymentIntent?.(input) ?? Promise.resolve(),
    createRefund: (input) => load().createRefund(input),
  }
}

const PAYMENT_INTENT_ID = /^pi_[A-Za-z0-9_]+$/
const SESSION_ID = /^cs_[A-Za-z0-9_]+$/
const CLIENT_SECRET = /^[A-Za-z0-9_-]+$/
const POLLABLE = new Set(['processing', 'requires_action'])

const orderOwnerSelect = { id: true, clerkUserId: true, customerId: true, stripeCheckoutSessionId: true }

function cleanId(value: string | null | undefined, pattern: RegExp): string {
  const id = value?.trim() ?? ''
  if (!id || id.length > 200 || !pattern.test(id)) return ''
  return id
}

function cleanSecret(value: string | null | undefined): string {
  const secret = value?.trim() ?? ''
  if (!secret || secret.length > 500 || !CLIENT_SECRET.test(secret)) return ''
  return secret
}

function owns(order: { clerkUserId: string | null; customerId: string | null }, viewer: ReturnViewer): boolean {
  return Boolean(viewer && orderVisibleTo(order, viewer))
}

function snapshot(intent: PaymentIntentResult): PaymentIntentSnapshot {
  return {
    id: intent.id,
    status: intent.status,
    amount: intent.amount,
    currency: intent.currency,
    metadata: intent.metadata ?? {},
  }
}

async function retrieveIntent(
  payments: TicketPayments,
  paymentIntentId: string,
): Promise<PaymentIntentResult | null | 'unavailable'> {
  try {
    return await payments.retrievePaymentIntent(paymentIntentId)
  } catch (error) {
    console.error(JSON.stringify({
      level: 'error',
      msg: 'ticket_return_payment_intent_unavailable',
      paymentIntentId,
      error: error instanceof Error ? error.message : 'retrieve failed',
    }))
    return 'unavailable'
  }
}

/**
 * Issues tickets from a succeeded PaymentIntent when the webhook has not yet,
 * using the same fulfillPaymentIntentSucceeded path. Viewing still requires the
 * PaymentIntent client secret, the free-order return secret, or the signed-in owner.
 */
export async function resolveTicketReturn(
  query: ReturnQuery,
  deps: { payments: TicketPayments; sender: EmailSender; viewer?: ReturnViewer },
): Promise<ReturnResolution> {
  const paymentIntentId = cleanId(query.paymentIntentId, PAYMENT_INTENT_ID)
  const sessionId = cleanId(query.sessionId, SESSION_ID)
  const clientSecret = cleanSecret(query.clientSecret)
  const viewer = deps.viewer ?? null

  if (paymentIntentId.startsWith('pi_free_')) {
    return resolveFreeOrder(paymentIntentId, clientSecret, viewer)
  }
  if (paymentIntentId) {
    return resolvePaidIntent(paymentIntentId, clientSecret, sessionId, viewer, deps)
  }
  if (sessionId) return resolveCheckoutSession(sessionId, viewer)
  return { state: 'confirming' }
}

async function resolveFreeOrder(
  paymentIntentId: string,
  clientSecret: string,
  viewer: ReturnViewer,
): Promise<ReturnResolution> {
  const order = await getPrisma().order.findUnique({
    where: { stripePaymentIntentId: paymentIntentId },
    select: orderOwnerSelect,
  })
  if (!order) return { state: 'confirming' }
  const secretOk = clientSecret.length > 0 && secretsMatch(freeOrderClientSecret(paymentIntentId), clientSecret)
  if (!secretOk && !owns(order, viewer)) return { state: 'unauthorized' }
  return { state: 'ready', orderId: order.id }
}

async function resolvePaidIntent(
  paymentIntentId: string,
  clientSecret: string,
  sessionId: string,
  viewer: ReturnViewer,
  deps: { payments: TicketPayments; sender: EmailSender },
): Promise<ReturnResolution> {
  const prisma = getPrisma()
  const [existing, intent] = await Promise.all([
    prisma.order.findUnique({ where: { stripePaymentIntentId: paymentIntentId }, select: orderOwnerSelect }),
    retrieveIntent(deps.payments, paymentIntentId),
  ])

  let order = existing
  if (!order && intent && intent !== 'unavailable' && intent.status === 'succeeded') {
    await fulfillPaymentIntentSucceeded(snapshot(intent), deps)
    order = await prisma.order.findUnique({
      where: { stripePaymentIntentId: paymentIntentId },
      select: orderOwnerSelect,
    })
  }

  const ownerOk = Boolean(order && owns(order, viewer))
  if (intent === 'unavailable' || !intent) {
    if (ownerOk && order) return { state: 'ready', orderId: order.id }
    if (clientSecret) {
      return { state: 'processing', paymentIntentId, clientSecret, sessionId }
    }
    return { state: 'unauthorized' }
  }

  const secretOk = clientSecret.length > 0 && secretsMatch(intent.clientSecret, clientSecret)
  if (!secretOk && !ownerOk) return { state: 'unauthorized' }
  if (order) return { state: 'ready', orderId: order.id }
  if (POLLABLE.has(intent.status) || intent.status === 'succeeded') {
    return { state: 'processing', paymentIntentId, clientSecret, sessionId }
  }
  return { state: 'confirming' }
}

async function resolveCheckoutSession(sessionId: string, viewer: ReturnViewer): Promise<ReturnResolution> {
  const prisma = getPrisma()
  const order = await prisma.order.findUnique({
    where: { stripeCheckoutSessionId: sessionId },
    select: orderOwnerSelect,
  })
  if (!order) {
    const hold = await prisma.inventoryHold.findFirst({
      where: { stripeCheckoutSessionId: sessionId },
      select: { id: true },
    })
    if (!hold) return { state: 'confirming' }
    return { state: 'processing', paymentIntentId: '', clientSecret: '', sessionId }
  }
  if (order.stripeCheckoutSessionId !== sessionId && !owns(order, viewer)) {
    return { state: 'unauthorized' }
  }
  return { state: 'ready', orderId: order.id }
}

export async function returnStatusResult(
  query: ReturnQuery,
  deps: { payments: TicketPayments; sender: EmailSender; viewer?: ReturnViewer },
): Promise<{ httpStatus: number; body: { status: 'ready' | 'processing' | 'pending' | 'unauthorized' } }> {
  const result = await resolveTicketReturn(query, deps)
  if (result.state === 'unauthorized') return { httpStatus: 401, body: { status: 'unauthorized' } }
  if (result.state === 'ready') return { httpStatus: 200, body: { status: 'ready' } }
  if (result.state === 'processing') return { httpStatus: 200, body: { status: 'processing' } }
  return { httpStatus: 200, body: { status: 'pending' } }
}

const returnInclude = {
  tickets: {
    orderBy: { id: 'asc' as const },
    include: { ticketType: { select: { name: true } } },
  },
  event: { include: { venue: true } },
}

export async function loadReturnTickets(orderId: string): Promise<ReturnOrderView | null> {
  const order = await getPrisma().order.findUnique({
    where: { id: orderId },
    include: returnInclude,
  })
  if (!order) return null

  const summaryDate = formatChicagoDate(new Date(order.event.startsAt), {
    weekday: 'long', month: 'long', day: 'numeric', year: 'numeric',
  })
  const dateLabel = formatChicagoDate(new Date(order.event.startsAt), {
    weekday: 'short', month: 'short', day: 'numeric', year: 'numeric',
  })
  const venueLine = `${order.event.venue.name} · ${order.event.venue.city}, ${order.event.venue.state}`

  let keys: ReturnType<typeof loadSigningKeys> | null = null
  if (order.failureReason !== 'sold_out_at_payment') {
    try {
      keys = loadSigningKeys()
    } catch {
      keys = null
    }
  }

  const tickets: ReturnTicketView[] = []
  const labels = await entryLabels(getPrisma(), order.tickets.map((ticket) => ({ ticketTypeId: ticket.ticketTypeId, timeZone: order.event.venue.timezone })))
  for (const ticket of order.tickets) {
    let qrSvg: string | null = null
    if (keys && ticket.status === 'issued') {
      try {
        const token = signTicketToken({
          tid: ticket.id,
          eid: ticket.eventId,
          v: ticket.tokenVersion,
          kid: keys.kid,
        }, keys)
        const svg = await QRCode.toString(token, { type: 'svg', margin: 1, errorCorrectionLevel: 'M' })
        if (!/<script/i.test(svg)) qrSvg = svg
      } catch {
        qrSvg = null
      }
    }
    const walletUrl = ticket.status === 'issued'
      ? await googleWalletSaveUrl({
        publicNumber: order.publicNumber,
        email: order.email,
        event: order.event,
        tickets: [ticket],
      }, [ticket])
      : null
    const appleToken = buildApplePassToken(ticket)
    const applePassUrl = appleToken && applePassConfigured()
      ? `${siteOrigin()}/api/tickets/apple-pass/${encodeURIComponent(appleToken)}`
      : null
    tickets.push({
      id: ticket.id,
      eventName: order.event.name,
      dateLabel,
      venueName: order.event.venue.name,
      holderName: ticket.ownerName,
      ticketTypeName: withEntryLabel(ticket.ticketType.name, labels.get(ticket.ticketTypeId)),
      orderNumber: order.publicNumber,
      qrSvg,
      walletUrl,
      applePassUrl,
    })
  }

  return {
    id: order.id,
    publicNumber: order.publicNumber,
    email: order.email,
    totalCents: order.totalCents,
    status: order.status,
    failureReason: order.failureReason,
    eventName: order.event.name,
    eventSlug: order.event.slug,
    isSample: order.event.isSample,
    summaryDate,
    venueLine,
    tickets,
  }
}
