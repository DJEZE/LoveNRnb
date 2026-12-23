import { SAMPLE_BANNER, SUPPORT_EMAIL } from './config'
import { publicAddress } from './event-display'
import { isPoshVipUrl } from './posh'
import { buildEventIcs, googleCalendarUrl, type CalendarEvent } from './ics'
import { escapeHtml, formatCents } from './money'

/**
 * The only LoveNRnB Live artwork in the repo is the apple touch icon
 * (180×180). It is shown at half size so the file is retina on phone screens.
 * public/images/lovenrnb-logo.png is the Fest lockup, used in the site nav.
 */
export const LIVE_LOGO_PATH = '/apple-touch-icon.png'
export const LIVE_LOGO_DISPLAY_PX = 90

export const SERVICE_FEE_LABEL = 'Service fee (incl. sales tax)'
export const DOOR_LINE = 'Show this ticket from your Apple Wallet or Google Wallet, or open it from your LoveNRnB account at the door. Screenshots aren\'t accepted.'
export const RECEIPT_LINE = 'This message is your ticket receipt. It is not a newsletter.'
export const REFUND_NOTICE_LINE = 'This message is your refund notice.'

const FONT = 'Arial, Helvetica, sans-serif'
const RED = '#CC0000'
const INK = '#FFFFFF'
const CREAM = '#F0EDE8'
const MUTED = '#B9B9B9'
const CARD = '#141414'
const LINE = '#2A2A2A'
const BLACK = '#000000'

export type EmailVenue = {
  name: string
  address: string
  city: string
  state: string
  postalCode: string
  timezone: string
}

export type EmailLine = {
  label: string
  amountCents: number
}

export type EmailTicketCard = {
  ticketTypeName: string
  holderName: string
  passUrl: string
  qrSrc: string
  attachmentName: string
}

export type TicketEmailInput = {
  origin: string
  publicNumber: string
  eventName: string
  eventSlug: string
  isSample: boolean
  agePolicy: string
  startsAt: Date
  doorsAt: Date
  endsAt: Date | null
  venue: EmailVenue
  hideAddress?: boolean
  heroImageUrl: string | null
  currency: string
  lines: EmailLine[]
  totalCents: number
  tickets: EmailTicketCard[]
  walletUrl: string | null
  applePassUrl?: string | null
  buyer?: { name: string; email: string; phone?: string | null }
  logoSrc?: string
  stampedAt?: Date
  /** "Hosted by …" — who is putting the event on. LoveNRnB stays the ticketing platform. */
  hostedBy?: string | null
}

export type ApologyEmailInput = {
  origin: string
  publicNumber: string
  eventName: string
  isSample: boolean
  doorsAt: Date
  venue: EmailVenue
  hideAddress?: boolean
  heroImageUrl: string | null
  totalCents: number
  currency: string
  logoSrc?: string
}

export type RenderedTicketEmail = {
  subject: string
  preheader: string
  html: string
  text: string
  ics: string
  icsFilename: string
  googleCalendarUrl: string
}

export function orderReceiptLines(order: {
  items: { ticketType: { name: string }; quantity: number; lineTotalCents: number }[]
  faceCents: number
  discountCents: number
  buyerFeeCents: number
}): EmailLine[] {
  const lines: EmailLine[] = order.items.length > 0
    ? order.items.map((item) => ({
      label: `${item.ticketType.name} × ${item.quantity}`,
      amountCents: item.lineTotalCents,
    }))
    : (order.faceCents > 0 ? [{ label: 'Tickets', amountCents: order.faceCents }] : [])
  if (order.discountCents > 0) {
    lines.push({ label: 'Discount', amountCents: -order.discountCents })
  }
  lines.push({ label: SERVICE_FEE_LABEL, amountCents: order.buyerFeeCents })
  return lines
}

export function formatVenueDate(date: Date, timeZone: string): string {
  return new Intl.DateTimeFormat('en-US', {
    timeZone,
    weekday: 'long',
    month: 'long',
    day: 'numeric',
    year: 'numeric',
  }).format(date)
}

export function formatVenueTime(date: Date, timeZone: string): string {
  return new Intl.DateTimeFormat('en-US', {
    timeZone,
    hour: 'numeric',
    minute: '2-digit',
    timeZoneName: 'short',
  }).format(date)
}

export function buildTicketEmail(input: TicketEmailInput): RenderedTicketEmail {
  const timeZone = input.venue.timezone
  const showDate = formatVenueDate(input.startsAt, timeZone)
  const showTime = formatVenueTime(input.startsAt, timeZone)
  const doorDate = formatVenueDate(input.doorsAt, timeZone)
  const doorTime = formatVenueTime(input.doorsAt, timeZone)
  const doorsLabel = doorDate === showDate ? `Doors ${doorTime}` : `Doors ${doorDate}, ${doorTime}`
  const place = locationLine(input.venue, input.hideAddress === true)
  const street = publicAddress(input.venue, { hideAddress: input.hideAddress === true })
  const cityLine = [input.venue.city, input.venue.state].map((part) => part.trim()).filter(Boolean).join(', ')
  const mapsUrl = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(place)}`
  const pageUrl = `${input.origin}/e/${encodeURIComponent(input.eventSlug)}`
  const subject = `You're in: ${input.eventName} tickets`
  const preheader = `${DOOR_LINE} ${showDate} at ${input.venue.name}.`
  const money = (cents: number) => formatCents(cents, input.currency)
  const logoSrc = usableImageSrc(input.logoSrc) ?? usableImageSrc(`${input.origin}${LIVE_LOGO_PATH}`)
  const heroSrc = usableImageSrc(input.heroImageUrl)
  const walletUrl = usableHttpUrl(input.walletUrl)
  const applePassUrl = usableHttpUrl(input.applePassUrl ?? null)
  const calendar = calendarEvent(input, {
    place,
    pageUrl,
    showTime,
    doorsLabel,
  })
  const ics = buildEventIcs({ ...calendar, stampedAt: input.stampedAt })
  const gcal = googleCalendarUrl(calendar)
  const icsFilename = `${safeSlug(input.eventSlug)}.ics`
  const hasTickets = input.tickets.length > 0

  const text = [
    input.isSample ? SAMPLE_BANNER : '',
    hasTickets ? DOOR_LINE : '',
    '',
    `You're in: ${input.eventName}`,
    input.hostedBy ? `${input.hostedBy} · Tickets by LoveNRnB` : '',
    showDate,
    `Show ${showTime}`,
    doorsLabel,
    '',
    input.venue.name,
    street ?? cityLine,
    `Directions: ${mapsUrl}`,
    '',
    `Age: ${input.agePolicy}`,
    `Order ${input.publicNumber}`,
    input.buyer?.name ? `Buyer: ${input.buyer.name}` : '',
    input.buyer?.email ?? '',
    input.buyer?.phone ?? '',
    '',
    'Your order',
    ...input.lines.map((line) => `${line.label} — ${money(line.amountCents)}`),
    `Total paid — ${money(input.totalCents)}`,
    '',
    hasTickets ? 'Tickets' : '',
    ...input.tickets.flatMap((ticket, index) => [
      `${index + 1}. ${ticket.ticketTypeName} — ${ticket.holderName}`,
      `View ticket: ${ticket.passUrl}`,
      `QR code is in this email and attached as ${ticket.attachmentName}.`,
      '',
    ]),
    `Add to Google Calendar: ${gcal}`,
    `A calendar file is attached (${icsFilename}).`,
    walletUrl ? `Add to Google Wallet: ${walletUrl}` : '',
    input.applePassUrl ? `Add to Apple Wallet: ${input.applePassUrl}` : '',
    '',
    `Questions? Email ${SUPPORT_EMAIL}`,
    'LoveNRnB, Houston, TX',
    RECEIPT_LINE,
  ].filter((line) => line !== undefined).join('\n').replace(/\n{3,}/g, '\n\n').trim() + '\n'

  const rows = [
    accentRow(),
    input.isSample ? bannerRow() : '',
    logoSrc ? logoRow(logoSrc) : '',
    heroSrc ? flyerRow(heroSrc, `${input.eventName} flyer`) : '',
    contentRow(`
      <p style="margin:0 0 8px;font-family:${FONT};font-size:12px;line-height:16px;letter-spacing:0.18em;text-transform:uppercase;color:${RED};">You're in</p>
      <h1 style="margin:0;font-family:${FONT};font-size:32px;line-height:36px;font-weight:700;color:${INK};">${escapeHtml(input.eventName)}</h1>
      ${input.hostedBy ? `<p style="margin:6px 0 0;font-family:${FONT};font-size:14px;line-height:20px;color:${CREAM};">${escapeHtml(input.hostedBy)} · Tickets by LoveNRnB</p>` : ''}
      <p style="margin:16px 0 0;font-family:${FONT};font-size:18px;line-height:24px;color:${CREAM};">${escapeHtml(showDate)}</p>
      <p style="margin:4px 0 0;font-family:${FONT};font-size:16px;line-height:22px;color:${INK};">Show ${escapeHtml(showTime)}</p>
      <p style="margin:2px 0 0;font-family:${FONT};font-size:16px;line-height:22px;color:${INK};">${escapeHtml(doorsLabel)}</p>
      <p style="margin:16px 0 0;font-family:${FONT};font-size:16px;line-height:22px;font-weight:700;color:${INK};">${escapeHtml(input.venue.name)}</p>
      ${street ? `<p style="margin:2px 0 0;font-family:${FONT};font-size:14px;line-height:20px;color:${CREAM};">${escapeHtml(street)}</p>` : ''}
      ${!street && cityLine ? `<p style="margin:2px 0 0;font-family:${FONT};font-size:14px;line-height:20px;color:${CREAM};">${escapeHtml(cityLine)}</p>` : ''}
      <p style="margin:8px 0 0;font-family:${FONT};font-size:14px;line-height:20px;"><a href="${escapeHtml(mapsUrl)}" target="_blank" style="color:${INK};text-decoration:underline;">Get directions</a></p>
      <p style="margin:16px 0 0;font-family:${FONT};font-size:13px;line-height:18px;letter-spacing:0.08em;text-transform:uppercase;color:${MUTED};">Age</p>
      <p style="margin:2px 0 0;font-family:${FONT};font-size:15px;line-height:21px;color:${CREAM};">${escapeHtml(input.agePolicy)}</p>
      <p style="margin:16px 0 0;font-family:${FONT};font-size:13px;line-height:18px;letter-spacing:0.08em;text-transform:uppercase;color:${MUTED};">Order</p>
      <p style="margin:2px 0 0;font-family:${FONT};font-size:18px;line-height:24px;font-weight:700;color:${INK};">${escapeHtml(input.publicNumber)}</p>
      ${input.buyer ? `<p style="margin:16px 0 0;font-family:${FONT};font-size:13px;line-height:18px;letter-spacing:0.08em;text-transform:uppercase;color:${MUTED};">Buyer</p>
      <p style="margin:2px 0 0;font-family:${FONT};font-size:15px;line-height:21px;color:${CREAM};">${escapeHtml(input.buyer.name)}</p>
      <p style="margin:2px 0 0;font-family:${FONT};font-size:15px;line-height:21px;color:${CREAM};">${escapeHtml(input.buyer.email)}</p>
      ${input.buyer.phone ? `<p style="margin:2px 0 0;font-family:${FONT};font-size:15px;line-height:21px;color:${CREAM};">${escapeHtml(input.buyer.phone)}</p>` : ''}` : ''}
    `),
    contentRow(breakdownTable(input.lines, input.totalCents, money), '0 24px 8px'),
    hasTickets ? contentRow(`
      <p style="margin:0;font-family:${FONT};font-size:15px;line-height:22px;color:${CREAM};">${escapeHtml(DOOR_LINE)}</p>
    `, '8px 24px 4px') : '',
    ...input.tickets.map((ticket, index) => ticketCard(ticket, index, input.tickets.length)),
    contentRow(`
      <p style="margin:0 0 12px;font-family:${FONT};font-size:12px;line-height:16px;letter-spacing:0.16em;text-transform:uppercase;color:${MUTED};">Add to calendar</p>
      ${emailButton(gcal, 'Add to Google Calendar', 'outline')}
      <p style="margin:12px 0 0;font-family:${FONT};font-size:13px;line-height:18px;color:${MUTED};">A calendar file is attached (${escapeHtml(icsFilename)}).</p>
    `, '8px 24px 8px'),
    (walletUrl || applePassUrl) ? contentRow(`
      <p style="margin:0 0 12px;font-family:${FONT};font-size:12px;line-height:16px;letter-spacing:0.16em;text-transform:uppercase;color:${MUTED};">Save to your phone</p>
      ${applePassUrl ? emailButton(applePassUrl, 'Add to Apple Wallet', 'outline') : ''}
      ${walletUrl ? `<div style="margin-top:${applePassUrl ? '8px' : '0'}">${emailButton(walletUrl, 'Add to Google Wallet', 'outline')}</div>` : ''}
    `, '8px 24px 20px') : '',
    footerRows(`Questions? Email <a href="mailto:${escapeHtml(SUPPORT_EMAIL)}" style="color:${CREAM};text-decoration:underline;">${escapeHtml(SUPPORT_EMAIL)}</a>`, RECEIPT_LINE),
  ]

  return {
    subject,
    preheader,
    html: documentShell({ subject, preheader, rows: rows.join('') }),
    text,
    ics,
    icsFilename,
    googleCalendarUrl: gcal,
  }
}

export function buildApologyEmail(input: ApologyEmailInput): { subject: string; html: string; text: string } {
  const timeZone = input.venue.timezone
  const doorDate = formatVenueDate(input.doorsAt, timeZone)
  const doorTime = formatVenueTime(input.doorsAt, timeZone)
  const doorsLabel = `Doors ${doorDate}, ${doorTime}`
  const place = locationLine(input.venue, input.hideAddress === true)
  const street = publicAddress(input.venue, { hideAddress: input.hideAddress === true })
  const cityLine = [input.venue.city, input.venue.state].map((part) => part.trim()).filter(Boolean).join(', ')
  const amount = formatCents(input.totalCents, input.currency)
  const subject = `Refund for ${input.eventName} (${input.publicNumber})`
  const preheader = `Your payment of ${amount} is being refunded to the same card.`
  const logoSrc = usableImageSrc(input.logoSrc) ?? usableImageSrc(`${input.origin}${LIVE_LOGO_PATH}`)
  const heroSrc = usableImageSrc(input.heroImageUrl)
  const reason = `We could not issue tickets for ${input.eventName}. The seats sold out while the payment was confirming. The charge is being refunded to the same card.`

  const textLines = [
    `Order ${input.publicNumber}`,
    '',
    reason,
    '',
    input.eventName,
    place,
    doorsLabel,
    `Amount ${amount}`,
    '',
    `Email ${SUPPORT_EMAIL} if the refund does not appear.`,
    '',
    'LoveNRnB, Houston, TX',
    REFUND_NOTICE_LINE,
  ]
  if (input.isSample) textLines.unshift(SAMPLE_BANNER, '')
  const text = textLines.join('\n').replace(/\n{3,}/g, '\n\n').trim() + '\n'

  const rows = [
    accentRow(),
    input.isSample ? bannerRow() : '',
    logoSrc ? logoRow(logoSrc) : '',
    heroSrc ? flyerRow(heroSrc, `${input.eventName} flyer`) : '',
    contentRow(`
      <h1 style="margin:0 0 12px;font-family:${FONT};font-size:28px;line-height:32px;font-weight:700;color:${INK};">Your payment is being refunded</h1>
      <p style="margin:0 0 12px;font-family:${FONT};font-size:16px;line-height:24px;color:${CREAM};">${escapeHtml(reason)}</p>
      <p style="margin:0 0 4px;font-family:${FONT};font-size:15px;line-height:22px;color:${INK};">Order ${escapeHtml(input.publicNumber)}</p>
      <p style="margin:0 0 4px;font-family:${FONT};font-size:15px;line-height:22px;color:${INK};">${escapeHtml(input.eventName)}</p>
      <p style="margin:0 0 4px;font-family:${FONT};font-size:15px;line-height:22px;color:${CREAM};">${escapeHtml(place)}</p>
      <p style="margin:0 0 4px;font-family:${FONT};font-size:15px;line-height:22px;color:${CREAM};">${escapeHtml(doorsLabel)}</p>
      <p style="margin:0;font-family:${FONT};font-size:16px;line-height:22px;font-weight:700;color:${INK};">Amount ${escapeHtml(amount)}</p>
    `),
    footerRows(
      `Email <a href="mailto:${escapeHtml(SUPPORT_EMAIL)}" style="color:${CREAM};text-decoration:underline;">${escapeHtml(SUPPORT_EMAIL)}</a> if the refund does not appear.`,
      REFUND_NOTICE_LINE,
    ),
  ]

  return {
    subject,
    html: documentShell({ subject, preheader, rows: rows.join('') }),
    text,
  }
}

function calendarEvent(
  input: TicketEmailInput,
  details: { place: string; pageUrl: string; showTime: string; doorsLabel: string },
): CalendarEvent {
  return {
    uid: `${safeSlug(input.publicNumber)}@lovenrnb.com`,
    title: input.eventName,
    description: [
      `${details.doorsLabel}. Show ${details.showTime}.`,
      `Age: ${input.agePolicy}`,
      `Order ${input.publicNumber}`,
      DOOR_LINE,
      details.pageUrl,
    ].join('\n'),
    location: details.place,
    startsAt: input.startsAt,
    endsAt: input.endsAt,
    timeZone: input.venue.timezone,
    url: details.pageUrl,
  }
}

function locationLine(venue: EmailVenue, hideAddress: boolean): string {
  const address = publicAddress(venue, { hideAddress })
  if (address) return `${venue.name}, ${address}`
  const city = [venue.city, venue.state].map((part) => part.trim()).filter(Boolean).join(', ')
  return city ? `${venue.name}, ${city}` : venue.name
}

function safeSlug(value: string): string {
  const cleaned = value.replace(/[^A-Za-z0-9._-]+/g, '-').replace(/^-+|-+$/g, '')
  return cleaned.slice(0, 80) || 'event'
}

function usableHttpUrl(value: string | null | undefined): string | null {
  if (!value) return null
  const trimmed = value.trim()
  if (!trimmed || /[\s<>"']/.test(trimmed)) return null
  if (!/^https?:\/\//i.test(trimmed)) return null
  if (isPoshVipUrl(trimmed)) return null
  return trimmed
}

function usableImageSrc(value: string | null | undefined): string | null {
  const http = usableHttpUrl(value ?? null)
  if (http) return http
  if (!value) return null
  const trimmed = value.trim()
  if (!trimmed || /[\s<>"']/.test(trimmed)) return null
  if (/^data:image\/(?:png|jpe?g|gif|webp);base64,[a-z0-9+/=]+$/i.test(trimmed)) return trimmed
  if (/^[a-z0-9][a-z0-9._-]*$/i.test(trimmed)) return trimmed
  return null
}

function documentShell(input: { subject: string; preheader: string; rows: string }): string {
  const pad = '&nbsp;&zwnj;'.repeat(90)
  return `<!DOCTYPE html>
<html lang="en" xmlns="http://www.w3.org/1999/xhtml" xmlns:v="urn:schemas-microsoft-com:vml" xmlns:o="urn:schemas-microsoft-com:office:office">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<meta http-equiv="X-UA-Compatible" content="IE=edge">
<meta name="color-scheme" content="dark">
<meta name="supported-color-schemes" content="dark">
<title>${escapeHtml(input.subject)}</title>
<!--[if mso]>
<noscript>
<xml>
<o:OfficeDocumentSettings>
<o:AllowPNG/>
<o:PixelsPerInch>96</o:PixelsPerInch>
</o:OfficeDocumentSettings>
</xml>
</noscript>
<![endif]-->
<style>
  :root { color-scheme: dark; supported-color-schemes: dark; }
  body, table, td { margin: 0; padding: 0; }
  img { border: 0; outline: none; text-decoration: none; -ms-interpolation-mode: bicubic; }
  table { border-collapse: collapse; }
  a { color: ${INK}; }
  @media only screen and (max-width: 620px) {
    .container { width: 100% !important; }
  }
</style>
</head>
<body bgcolor="${BLACK}" style="margin:0;padding:0;background-color:${BLACK};color:${INK};">
<div style="display:none;font-size:1px;line-height:1px;max-height:0;max-width:0;opacity:0;overflow:hidden;mso-hide:all;color:${BLACK};">${escapeHtml(input.preheader)}${pad}</div>
<table role="presentation" width="100%" border="0" cellspacing="0" cellpadding="0" bgcolor="${BLACK}" style="background-color:${BLACK};">
<tr>
<td align="center" bgcolor="${BLACK}" style="background-color:${BLACK};padding:0;">
<!--[if mso]><table role="presentation" width="600" align="center" border="0" cellspacing="0" cellpadding="0"><tr><td><![endif]-->
<table role="presentation" class="container" width="100%" border="0" cellspacing="0" cellpadding="0" bgcolor="${BLACK}" style="width:100%;max-width:600px;background-color:${BLACK};">
${input.rows}
</table>
<!--[if mso]></td></tr></table><![endif]-->
</td>
</tr>
</table>
</body>
</html>`
}

function accentRow(): string {
  return `<tr><td bgcolor="${RED}" height="4" style="background-color:${RED};height:4px;line-height:4px;font-size:0;">&nbsp;</td></tr>`
}

function bannerRow(): string {
  return `<tr><td bgcolor="#FFFFFF" style="background-color:#FFFFFF;padding:14px 24px;font-family:${FONT};font-size:14px;line-height:20px;font-weight:700;color:#000000;">${escapeHtml(SAMPLE_BANNER)}</td></tr>`
}

function logoRow(src: string): string {
  return `<tr><td align="center" bgcolor="${BLACK}" style="background-color:${BLACK};padding:28px 24px 20px;">
<img src="${escapeHtml(src)}" alt="LoveNRnB Live" width="${LIVE_LOGO_DISPLAY_PX}" height="${LIVE_LOGO_DISPLAY_PX}" style="display:block;width:${LIVE_LOGO_DISPLAY_PX}px;height:${LIVE_LOGO_DISPLAY_PX}px;border:0;outline:none;text-decoration:none;">
</td></tr>`
}

function flyerRow(src: string, alt: string): string {
  return `<tr><td bgcolor="${BLACK}" style="background-color:${BLACK};padding:0;line-height:0;font-size:0;">
<img src="${escapeHtml(src)}" alt="${escapeHtml(alt)}" width="600" style="display:block;width:100%;max-width:600px;height:auto;border:0;outline:none;text-decoration:none;">
</td></tr>`
}

function contentRow(inner: string, padding = '24px 24px 8px'): string {
  return `<tr><td class="px" bgcolor="${BLACK}" style="background-color:${BLACK};padding:${padding};">${inner}</td></tr>`
}

function breakdownTable(
  lines: EmailLine[],
  totalCents: number,
  money: (cents: number) => string,
): string {
  const body = lines.map((line) => `<tr>
<td style="padding:7px 0;font-family:${FONT};font-size:14px;line-height:20px;color:${CREAM};">${escapeHtml(line.label)}</td>
<td align="right" style="padding:7px 0 7px 12px;font-family:${FONT};font-size:14px;line-height:20px;color:${CREAM};white-space:nowrap;">${escapeHtml(money(line.amountCents))}</td>
</tr>`).join('')
  return `<table role="presentation" width="100%" border="0" cellspacing="0" cellpadding="0">
${body}
<tr>
<td style="padding:12px 0 0;border-top:1px solid ${LINE};font-family:${FONT};font-size:16px;line-height:22px;font-weight:700;color:${INK};">Total paid</td>
<td align="right" style="padding:12px 0 0 12px;border-top:1px solid ${LINE};font-family:${FONT};font-size:16px;line-height:22px;font-weight:700;color:${INK};white-space:nowrap;">${escapeHtml(money(totalCents))}</td>
</tr>
</table>`
}

function ticketCard(ticket: EmailTicketCard, index: number, total: number): string {
  const qr = usableImageSrc(ticket.qrSrc)
  const pass = usableHttpUrl(ticket.passUrl)
  return `<tr><td class="px" bgcolor="${BLACK}" style="background-color:${BLACK};padding:12px 16px;">
<table role="presentation" width="100%" border="0" cellspacing="0" cellpadding="0" bgcolor="${CARD}" style="background-color:${CARD};border:1px solid ${LINE};">
<tr><td style="padding:18px 18px 8px;">
<p style="margin:0;font-family:${FONT};font-size:11px;line-height:14px;letter-spacing:0.16em;text-transform:uppercase;color:${RED};">Ticket ${index + 1} of ${total}</p>
<p style="margin:8px 0 0;font-family:${FONT};font-size:22px;line-height:26px;font-weight:700;color:${INK};">${escapeHtml(ticket.ticketTypeName)}</p>
<p style="margin:4px 0 0;font-family:${FONT};font-size:15px;line-height:21px;color:${CREAM};">${escapeHtml(ticket.holderName)}</p>
</td></tr>
${qr ? `<tr><td align="center" style="padding:8px 12px 4px;">
<table role="presentation" border="0" cellspacing="0" cellpadding="0" bgcolor="#FFFFFF" style="background-color:#FFFFFF;">
<tr><td bgcolor="#FFFFFF" style="background-color:#FFFFFF;padding:12px;">
<img src="${escapeHtml(qr)}" alt="${escapeHtml(`QR code for ${ticket.holderName}, ${ticket.ticketTypeName}`)}" width="280" height="280" style="display:block;width:280px;max-width:100%;height:auto;border:0;outline:none;text-decoration:none;">
</td></tr>
</table>
</td></tr>` : ''}
<tr><td align="center" style="padding:8px 18px 20px;">
${pass ? emailButton(pass, 'View ticket', 'solid') : ''}
<p style="margin:12px 0 0;font-family:${FONT};font-size:12px;line-height:16px;color:${MUTED};">Also attached as ${escapeHtml(ticket.attachmentName)}</p>
</td></tr>
</table>
</td></tr>`
}

function emailButton(href: string, label: string, variant: 'solid' | 'outline'): string {
  const safeHref = escapeHtml(href)
  const safeLabel = escapeHtml(label)
  const fill = variant === 'solid' ? RED : BLACK
  const border = variant === 'solid' ? RED : '#FFFFFF'
  const width = Math.min(280, Math.max(200, label.length * 11 + 56))
  return `<!--[if mso]>
<v:roundrect xmlns:v="urn:schemas-microsoft-com:vml" xmlns:w="urn:schemas-microsoft-com:office:word" href="${safeHref}" style="height:44px;v-text-anchor:middle;width:${width}px;" arcsize="0%" strokecolor="${border}" fillcolor="${fill}">
<w:anchorlock/>
<center style="color:#ffffff;font-family:Arial,Helvetica,sans-serif;font-size:14px;font-weight:bold;">${safeLabel}</center>
</v:roundrect>
<![endif]-->
<!--[if !mso]><!-->
<table role="presentation" border="0" cellspacing="0" cellpadding="0" align="center">
<tr>
<td align="center" bgcolor="${fill}" style="background-color:${fill};border:1px solid ${border};">
<a href="${safeHref}" target="_blank" style="display:inline-block;padding:14px 28px;font-family:${FONT};font-size:14px;line-height:16px;font-weight:700;letter-spacing:0.08em;text-transform:uppercase;color:#ffffff;text-decoration:none;">${safeLabel}</a>
</td>
</tr>
</table>
<!--<![endif]-->`
}

function footerRows(supportHtml: string, notice: string): string {
  return `<tr><td bgcolor="${BLACK}" style="background-color:${BLACK};padding:8px 24px 36px;">
<p style="margin:0 0 8px;font-family:${FONT};font-size:13px;line-height:18px;color:${MUTED};">${supportHtml}</p>
<p style="margin:0 0 4px;font-family:${FONT};font-size:12px;line-height:18px;color:${MUTED};">LoveNRnB, Houston, TX</p>
<p style="margin:0;font-family:${FONT};font-size:12px;line-height:18px;color:${MUTED};">${escapeHtml(notice)}</p>
</td></tr>`
}
