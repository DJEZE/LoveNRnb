import { SUPPORT_EMAIL } from './config'
import { getPrisma } from './db'
import { isCustomDoorPayment } from './door-custom'
import { brevoSender, type EmailSender } from './email'
import { escapeHtml, formatCents } from './money'
import { getTicketStripe } from './payments'

const FONT = 'Arial, Helvetica, sans-serif'
const RED = '#CC0000'
const INK = '#FFFFFF'
const CREAM = '#F0EDE8'
const MUTED = '#B9B9B9'
const BLACK = '#000000'

export type DoorReceiptStatus = 'approved' | 'declined'

export type DoorReceiptFacts = {
  status: DoorReceiptStatus
  eventName: string
  amountCents: number
  brand: string | null
  last4: string | null
  when: Date
  /** What a custom door sale was for. Regular ticket sales leave this out. */
  item?: string | null
}

const BRAND_NAMES: Record<string, string> = {
  visa: 'Visa', mastercard: 'Mastercard', amex: 'American Express', discover: 'Discover', diners: 'Diners Club', jcb: 'JCB', unionpay: 'UnionPay',
}

export function cardLine(brand: string | null, last4: string | null): string | null {
  if (!last4 || !/^\d{4}$/.test(last4)) return null
  const name = brand ? (BRAND_NAMES[brand.toLowerCase()] ?? brand.replace(/[^A-Za-z ]/g, '').slice(0, 20)) : 'Card'
  return `${name} ending in ${last4}`
}

/** A short private receipt in the same look as the ticket emails. Pure, so it can be tested. */
export function buildDoorReceiptEmail(facts: DoorReceiptFacts): { subject: string; html: string; text: string } {
  const approved = facts.status === 'approved'
  const amount = formatCents(facts.amountCents)
  const card = cardLine(facts.brand, facts.last4)
  const dateText = new Intl.DateTimeFormat('en-US', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'America/Chicago' }).format(facts.when)
  const subject = approved ? `Your LoveNRnB receipt: ${amount}` : 'Your LoveNRnB payment was not completed'
  const headline = approved ? 'Payment received' : 'Payment declined'
  const note = approved
    ? 'Thanks for coming out. This is your receipt for tickets bought at the door.'
    : 'Your payment was not completed and you were not charged.'
  const rows: [string, string][] = [
    ['Event', facts.eventName],
    ...(facts.item ? ([['For', facts.item]] as [string, string][]) : []),
    [approved ? 'Amount paid' : 'Amount', amount],
    ...(card ? ([['Card', card]] as [string, string][]) : []),
    ['Date', `${dateText} CT`],
  ]
  const text = [headline, '', note, '', ...rows.map(([k, v]) => `${k}: ${v}`), '', `Questions? Email ${SUPPORT_EMAIL}`].join('\n')
  const rowHtml = rows.map(([k, v]) => `<tr><td style="padding:6px 0;font-family:${FONT};font-size:14px;color:${MUTED};">${escapeHtml(k)}</td><td align="right" style="padding:6px 0;font-family:${FONT};font-size:14px;color:${CREAM};">${escapeHtml(v)}</td></tr>`).join('')
  const html = `<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1.0"><meta name="color-scheme" content="dark"><title>${escapeHtml(subject)}</title></head>
<body bgcolor="${BLACK}" style="margin:0;padding:0;background-color:${BLACK};color:${INK};">
<table role="presentation" width="100%" border="0" cellspacing="0" cellpadding="0" bgcolor="${BLACK}" style="background-color:${BLACK};"><tr><td align="center">
<table role="presentation" width="100%" border="0" cellspacing="0" cellpadding="0" bgcolor="${BLACK}" style="width:100%;max-width:600px;background-color:${BLACK};">
<tr><td bgcolor="${RED}" height="4" style="background-color:${RED};height:4px;line-height:4px;font-size:0;">&nbsp;</td></tr>
<tr><td bgcolor="${BLACK}" style="background-color:${BLACK};padding:28px 24px 36px;">
<p style="margin:0 0 8px;font-family:${FONT};font-size:12px;line-height:16px;letter-spacing:0.18em;text-transform:uppercase;color:${RED};">Receipt</p>
<h1 style="margin:0;font-family:${FONT};font-size:28px;line-height:32px;font-weight:700;color:${INK};">${escapeHtml(headline)}</h1>
<p style="margin:16px 0 20px;font-family:${FONT};font-size:16px;line-height:22px;color:${CREAM};">${escapeHtml(note)}</p>
<table role="presentation" width="100%" border="0" cellspacing="0" cellpadding="0" style="border-top:1px solid #333333;border-bottom:1px solid #333333;">${rowHtml}</table>
<p style="margin:28px 0 0;font-family:${FONT};font-size:13px;line-height:18px;color:${MUTED};">Questions? Email <a href="mailto:${escapeHtml(SUPPORT_EMAIL)}" style="color:${CREAM};text-decoration:underline;">${escapeHtml(SUPPORT_EMAIL)}</a></p>
</td></tr></table></td></tr></table></body></html>`
  return { subject, html, text }
}

type IntentFacts = {
  id: string
  status: string
  amount: number
  metadata: Record<string, string>
  brand: string | null
  last4: string | null
}

export type ReceiptDeps = {
  loadIntent?: (id: string) => Promise<IntentFacts | null>
  eventName?: (eventId: string) => Promise<string | null>
  sender?: EmailSender
  now?: Date
}

async function loadIntentFromStripe(id: string): Promise<IntentFacts | null> {
  try {
    const intent = await getTicketStripe().paymentIntents.retrieve(id, { expand: ['latest_charge'] })
    const charge = typeof intent.latest_charge === 'object' ? intent.latest_charge : null
    const details = charge?.payment_method_details
    const card = details?.card_present ?? details?.interac_present ?? null
    return {
      id: intent.id,
      status: intent.status,
      amount: intent.amount,
      metadata: (intent.metadata ?? {}) as Record<string, string>,
      brand: (card as { brand?: string | null } | null)?.brand ?? null,
      last4: (card as { last4?: string | null } | null)?.last4 ?? null,
    }
  } catch {
    return null
  }
}

async function eventNameFromDb(eventId: string): Promise<string | null> {
  const row = await getPrisma().event.findUnique({ where: { id: eventId }, select: { name: true } })
  return row?.name ?? null
}

const PI_ID = /^pi_[A-Za-z0-9_]+$/
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

export type ReceiptResult = { ok: true } | { ok: false; status: number; error: string }

/**
 * Emails a private receipt for a door payment. Amount, card and event name come from Stripe and our own
 * database, never from the app. Only door PaymentIntents can be used, only by an admin or the staff member
 * who took the payment, and the status has to match what Stripe says. Nothing about tickets or pricing changes.
 */
export async function sendDoorReceipt(
  input: { paymentIntentId: unknown; email: unknown; status: unknown; staffEmail: string | null; isAdmin: boolean; canUseEvent?: (eventId: string | undefined) => boolean },
  deps: ReceiptDeps = {},
): Promise<ReceiptResult> {
  const id = typeof input.paymentIntentId === 'string' ? input.paymentIntentId.trim() : ''
  const email = typeof input.email === 'string' ? input.email.trim().toLowerCase() : ''
  if (!PI_ID.test(id)) return { ok: false, status: 400, error: 'Missing payment.' }
  if (!EMAIL.test(email) || email.length > 200) return { ok: false, status: 400, error: 'Enter a valid email address.' }
  if (input.status !== 'approved' && input.status !== 'declined') return { ok: false, status: 400, error: 'Bad request.' }

  const intent = await (deps.loadIntent ?? loadIntentFromStripe)(id)
  if (!intent || intent.metadata.source !== 'door') return { ok: false, status: 404, error: 'Payment not found.' }
  if (!input.isAdmin && (intent.metadata.staff_email ?? '').toLowerCase() !== (input.staffEmail ?? '').toLowerCase()) {
    return { ok: false, status: 403, error: 'You can only send receipts for payments you took.' }
  }
  if (input.canUseEvent && !input.canUseEvent(intent.metadata.event_id)) {
    return { ok: false, status: 403, error: 'You are not assigned to this event.' }
  }
  const succeeded = intent.status === 'succeeded'
  if ((input.status === 'approved') !== succeeded) {
    return { ok: false, status: 409, error: succeeded ? 'That payment went through.' : 'That payment was not approved.' }
  }
  const name = (await (deps.eventName ?? eventNameFromDb)(intent.metadata.event_id ?? '')) ?? 'LoveNRnB'
  const message = buildDoorReceiptEmail({
    status: input.status,
    eventName: name,
    amountCents: intent.amount,
    brand: intent.brand,
    last4: intent.last4,
    when: deps.now ?? new Date(),
    item: isCustomDoorPayment(intent.metadata) ? intent.metadata.custom_label : null,
  })
  try {
    await (deps.sender ?? brevoSender)({ to: email, subject: message.subject, html: message.html, text: message.text, attachments: [] })
  } catch (error) {
    console.error(JSON.stringify({ level: 'error', msg: 'door_receipt_failed', error: error instanceof Error ? error.message.slice(0, 120) : 'unknown' }))
    return { ok: false, status: 502, error: 'Could not send the receipt. Try again.' }
  }
  return { ok: true }
}
