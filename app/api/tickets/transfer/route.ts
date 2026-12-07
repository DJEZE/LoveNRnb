import { NextRequest, NextResponse } from 'next/server'
import { TICKET_ACCESS_COOKIE } from '@/lib/tickets/access-code'
import { deliverAccessEmail } from '@/lib/tickets/access-mail'
import { readTicketActor } from '@/lib/tickets/actor'
import { siteOrigin } from '@/lib/tickets/config'
import { clientIp } from '@/lib/tickets/rate-limit'
import { startTransfer } from '@/lib/tickets/transfer'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const DENIED = 'This ticket can\'t be transferred.'

export async function POST(req: NextRequest) {
  const actor = await readTicketActor(req.cookies.get(TICKET_ACCESS_COOKIE)?.value)
  if (!actor) return NextResponse.json({ message: 'Sign in to transfer a ticket.' }, { status: 401 })
  const body = await req.json().catch(() => null) as { ticketId?: unknown; toEmail?: unknown } | null
  const ticketId = typeof body?.ticketId === 'string' ? body.ticketId : ''
  const toEmail = typeof body?.toEmail === 'string' ? body.toEmail : ''
  if (!ticketId || !toEmail) return NextResponse.json({ message: DENIED }, { status: 400 })
  try {
    const result = await startTransfer({
      ticketId,
      toEmail,
      actorEmail: actor.email,
      actorVerified: actor.verified,
      ip: clientIp(req.headers.get('x-forwarded-for'), req.headers.get('x-real-ip')),
      origin: siteOrigin(),
      send: deliverAccessEmail,
    })
    if (!result.ok) {
      if (result.error === 'rate_limited') {
        return NextResponse.json({ message: 'Please wait a few minutes and try again.' }, { status: 429 })
      }
      if (result.error === 'invalid_email') {
        return NextResponse.json({ message: 'Enter the recipient\'s email address.' }, { status: 400 })
      }
      if (result.error === 'mail_unavailable') {
        return NextResponse.json({ message: 'We could not send the transfer email. Try again.' }, { status: 503 })
      }
      return NextResponse.json({ message: DENIED }, { status: 400 })
    }
    return NextResponse.json({ message: 'We emailed them a link to accept the transfer. You can cancel it until they do.' })
  } catch (error) {
    console.error(JSON.stringify({
      level: 'error',
      msg: 'ticket_transfer_failed',
      error: error instanceof Error ? error.message : 'transfer failed',
    }))
    return NextResponse.json({ message: DENIED }, { status: 400 })
  }
}
