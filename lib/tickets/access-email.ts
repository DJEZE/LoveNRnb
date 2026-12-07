import { SUPPORT_EMAIL } from './config'
import { escapeHtml } from './money'

/**
 * Same shell as the ticket receipt: black page, red bar, Arial, cream body,
 * red button. These notes are one-time access messages, not marketing.
 */

const FONT = 'Arial, Helvetica, sans-serif'
const RED = '#CC0000'
const INK = '#FFFFFF'
const CREAM = '#F0EDE8'
const MUTED = '#B9B9B9'
const BLACK = '#000000'

export type AccessEmail = {
  subject: string
  html: string
  text: string
}

function shell(subject: string, preheader: string, bodyHtml: string): string {
  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<meta name="color-scheme" content="dark">
<title>${escapeHtml(subject)}</title>
</head>
<body bgcolor="${BLACK}" style="margin:0;padding:0;background-color:${BLACK};color:${INK};">
<div style="display:none;font-size:1px;line-height:1px;max-height:0;max-width:0;opacity:0;overflow:hidden;color:${BLACK};">${escapeHtml(preheader)}</div>
<table role="presentation" width="100%" border="0" cellspacing="0" cellpadding="0" bgcolor="${BLACK}" style="background-color:${BLACK};">
<tr><td align="center" bgcolor="${BLACK}" style="background-color:${BLACK};padding:0;">
<table role="presentation" width="100%" border="0" cellspacing="0" cellpadding="0" bgcolor="${BLACK}" style="width:100%;max-width:600px;background-color:${BLACK};">
<tr><td bgcolor="${RED}" height="4" style="background-color:${RED};height:4px;line-height:4px;font-size:0;">&nbsp;</td></tr>
<tr><td bgcolor="${BLACK}" style="background-color:${BLACK};padding:28px 24px 36px;">
${bodyHtml}
<p style="margin:28px 0 0;font-family:${FONT};font-size:13px;line-height:18px;color:${MUTED};">Questions? Email <a href="mailto:${escapeHtml(SUPPORT_EMAIL)}" style="color:${CREAM};text-decoration:underline;">${escapeHtml(SUPPORT_EMAIL)}</a></p>
<p style="margin:8px 0 0;font-family:${FONT};font-size:12px;line-height:16px;color:${MUTED};">This message is not a newsletter.</p>
</td></tr>
</table>
</td></tr>
</table>
</body>
</html>`
}

function button(href: string, label: string): string {
  return `<table role="presentation" border="0" cellspacing="0" cellpadding="0">
<tr><td align="center" bgcolor="${RED}" style="background-color:${RED};border:1px solid ${RED};">
<a href="${escapeHtml(href)}" target="_blank" style="display:inline-block;padding:14px 28px;font-family:${FONT};font-size:14px;line-height:16px;font-weight:700;letter-spacing:0.08em;text-transform:uppercase;color:#ffffff;text-decoration:none;">${escapeHtml(label)}</a>
</td></tr>
</table>`
}

function eyebrow(text: string): string {
  return `<p style="margin:0 0 8px;font-family:${FONT};font-size:12px;line-height:16px;letter-spacing:0.18em;text-transform:uppercase;color:${RED};">${escapeHtml(text)}</p>`
}

function title(text: string): string {
  return `<h1 style="margin:0;font-family:${FONT};font-size:28px;line-height:32px;font-weight:700;color:${INK};">${escapeHtml(text)}</h1>`
}

function copy(text: string): string {
  return `<p style="margin:16px 0 0;font-family:${FONT};font-size:16px;line-height:22px;color:${CREAM};">${escapeHtml(text)}</p>`
}

export function buildLookupEmail(input: { origin: string; code: string; token: string }): AccessEmail {
  const link = `${input.origin}/find-tickets?token=${encodeURIComponent(input.token)}`
  const subject = 'Your LoveNRnB sign-in link'
  const text = [
    'Use this one-time link to see the tickets we have for this email address.',
    '',
    link,
    '',
    `Code: ${input.code}`,
    '',
    'The link and the code expire in 15 minutes and work once.',
    'If you did not ask for this, you can ignore this email.',
  ].join('\n')
  const html = shell(subject, 'Your one-time LoveNRnB sign-in link expires in 15 minutes.', [
    eyebrow('LoveNRnB'),
    title('Your tickets'),
    copy('Use this one-time link to see the tickets we have for this email address. It expires in 15 minutes and works once.'),
    `<div style="margin:20px 0;">${button(link, 'Show my tickets')}</div>`,
    `<p style="margin:0;font-family:${FONT};font-size:13px;line-height:18px;letter-spacing:0.08em;text-transform:uppercase;color:${MUTED};">Or enter this code</p>`,
    `<p style="margin:4px 0 0;font-family:${FONT};font-size:28px;line-height:32px;font-weight:700;letter-spacing:0.18em;color:${INK};">${escapeHtml(input.code)}</p>`,
    copy('If you did not ask for this, you can ignore this email.'),
  ].join(''))
  return { subject, html, text }
}

export function buildTransferOfferEmail(input: {
  origin: string
  token: string
  code: string
  eventName: string
  ticketName: string
}): AccessEmail {
  const link = `${input.origin}/find-tickets/transfer?token=${encodeURIComponent(input.token)}`
  const subject = 'Accept a LoveNRnB ticket'
  const text = [
    `${input.ticketName} for ${input.eventName} was transferred to this email address.`,
    'Accept it from the link below, or sign in with this email and open the link. The old QR code stops working once you accept.',
    '',
    link,
    '',
    `Code: ${input.code}`,
    '',
    'If you did not expect this, ignore this email and the ticket stays with the sender until you accept.',
  ].join('\n')
  const html = shell(subject, `Accept ${input.ticketName} for ${input.eventName}.`, [
    eyebrow('Ticket transfer'),
    title(input.eventName),
    copy(`${input.ticketName} was sent to this email address. Accept it to get a new QR code. The sender's QR code stops working when you accept.`),
    `<div style="margin:20px 0;">${button(link, 'Accept ticket')}</div>`,
    `<p style="margin:0;font-family:${FONT};font-size:13px;line-height:18px;letter-spacing:0.08em;text-transform:uppercase;color:${MUTED};">Or enter this code</p>`,
    `<p style="margin:4px 0 0;font-family:${FONT};font-size:28px;line-height:32px;font-weight:700;letter-spacing:0.18em;color:${INK};">${escapeHtml(input.code)}</p>`,
    copy('You can also sign in with this email address and open the link. If you did not expect this, ignore this email.'),
  ].join(''))
  return { subject, html, text }
}

export function buildTransferNoticeEmail(input: {
  role: 'sender-started' | 'sender-accepted' | 'sender-cancelled' | 'recipient-cancelled' | 'recipient-accepted'
  eventName: string
  ticketName: string
  otherEmail: string
  passUrl?: string | null
}): AccessEmail {
  const lines: Record<typeof input.role, { subject: string; text: string; title: string }> = {
    'sender-started': {
      subject: 'You started a LoveNRnB ticket transfer',
      title: 'Transfer started',
      text: `We emailed ${input.otherEmail} a link to accept ${input.ticketName} for ${input.eventName}. You can cancel it until they accept. Your QR code still works until then.`,
    },
    'sender-accepted': {
      subject: 'Your LoveNRnB ticket was transferred',
      title: 'Transfer complete',
      text: `${input.otherEmail} accepted ${input.ticketName} for ${input.eventName}. Your old QR code no longer works at the door.`,
    },
    'sender-cancelled': {
      subject: 'LoveNRnB ticket transfer cancelled',
      title: 'Transfer cancelled',
      text: `The transfer of ${input.ticketName} for ${input.eventName} to ${input.otherEmail} was cancelled. Your QR code still works.`,
    },
    'recipient-cancelled': {
      subject: 'LoveNRnB ticket transfer cancelled',
      title: 'Transfer cancelled',
      text: `The transfer of ${input.ticketName} for ${input.eventName} was cancelled before you accepted it.`,
    },
    'recipient-accepted': {
      subject: 'Your LoveNRnB ticket',
      title: 'This ticket is yours',
      text: `${input.ticketName} for ${input.eventName} is now on this email address. Open your ticket for the new QR code. The previous QR code does not work.`,
    },
  }
  const copyText = lines[input.role]
  const pass = input.passUrl && /^https?:\/\//.test(input.passUrl) ? input.passUrl : null
  const text = [copyText.text, pass ? `View ticket: ${pass}` : ''].filter(Boolean).join('\n\n')
  const html = shell(copyText.subject, copyText.text, [
    eyebrow('LoveNRnB'),
    title(copyText.title),
    copy(copyText.text),
    pass ? `<div style="margin:20px 0 0;">${button(pass, 'View ticket')}</div>` : '',
  ].join(''))
  return { subject: copyText.subject, html, text }
}
