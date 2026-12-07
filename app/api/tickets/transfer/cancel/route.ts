import { NextRequest, NextResponse } from 'next/server'
import { TICKET_ACCESS_COOKIE } from '@/lib/tickets/access-code'
import { deliverAccessEmail } from '@/lib/tickets/access-mail'
import { readTicketActor } from '@/lib/tickets/actor'
import { clientIp } from '@/lib/tickets/rate-limit'
import { cancelTransfer } from '@/lib/tickets/transfer'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export async function POST(req: NextRequest) {
  const actor = await readTicketActor(req.cookies.get(TICKET_ACCESS_COOKIE)?.value)
  if (!actor) return NextResponse.json({ message: 'Sign in to transfer a ticket.' }, { status: 401 })
  const body = await req.json().catch(() => null) as { ticketId?: unknown } | null
  const ticketId = typeof body?.ticketId === 'string' ? body.ticketId : ''
  if (!ticketId) return NextResponse.json({ message: 'This transfer can\'t be cancelled.' }, { status: 400 })
  const result = await cancelTransfer({
    ticketId,
    actorEmail: actor.email,
    actorVerified: actor.verified,
    ip: clientIp(req.headers.get('x-forwarded-for'), req.headers.get('x-real-ip')),
    send: deliverAccessEmail,
  })
  if (!result.ok) return NextResponse.json({ message: 'This transfer can\'t be cancelled.' }, { status: 400 })
  return NextResponse.json({ message: 'The transfer was cancelled.' })
}
