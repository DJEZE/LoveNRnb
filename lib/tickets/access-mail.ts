import { brevoSender } from './email'

export type AccessSender = (message: {
  to: string
  subject: string
  html: string
  text: string
}) => Promise<'sent' | 'skipped'>

/** Ticket mail goes out through Brevo. Tests set TICKET_EMAIL_DISABLE so this cannot send. */
export async function deliverAccessEmail(message: {
  to: string
  subject: string
  html: string
  text: string
}): Promise<'sent' | 'skipped'> {
  if (process.env.TICKET_EMAIL_DISABLE === '1') {
    throw new Error('Refusing to send a real ticket email while TICKET_EMAIL_DISABLE=1')
  }
  await brevoSender({
    to: message.to,
    subject: message.subject,
    html: message.html,
    text: message.text,
    attachments: [],
  })
  return 'sent'
}
