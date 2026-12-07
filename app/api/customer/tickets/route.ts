import { NextRequest, NextResponse } from 'next/server'
import { auth } from '@clerk/nextjs/server'
import { orderAccessWhere } from '@/lib/accounts/access'
import { viewerForClerkUser } from '@/lib/accounts/sync'
import { getPrisma } from '@/lib/tickets/db'
import { loadSigningKeys, signTicketToken } from '@/lib/tickets/qr'
import { ConfigError } from '@/lib/tickets/config'

export const runtime = 'nodejs'

export async function GET(req: NextRequest) {
  const { userId } = await auth()
  if (!userId) return NextResponse.json({ error: 'Not logged in' }, { status: 401 })
  const viewer = await viewerForClerkUser(userId)
  if (viewer.deleted) return NextResponse.json({ error: 'Not logged in' }, { status: 401 })
  const orderNumber = new URL(req.url).searchParams.get('order')
  const owner = orderAccessWhere(viewer)

  const tickets = await getPrisma().ticket.findMany({
    where: orderNumber
      ? { order: { publicNumber: orderNumber, ...owner }, status: { in: ['issued', 'checked_in'] } }
      : { order: owner, status: { in: ['issued', 'checked_in'] } },
    include: {
      event: { include: { venue: true } },
      order: { select: { publicNumber: true } },
      ticketType: { select: { name: true, admits: true } },
    },
    orderBy: { issuedAt: 'desc' },
    take: 100,
  })

  let keys: ReturnType<typeof loadSigningKeys> | null = null
  try { keys = loadSigningKeys() } catch (err) {
    if (err instanceof ConfigError) keys = null
  }

  const result = tickets.map((ticket) => {
    let signedToken: string | null = null
    if (keys) {
      try {
        signedToken = signTicketToken(
          { tid: ticket.id, eid: ticket.eventId, v: ticket.tokenVersion, kid: keys.kid },
          keys,
        )
      } catch { signedToken = null }
    }
    return {
      id: ticket.id,
      orderPublicNumber: ticket.order.publicNumber,
      eventName: ticket.event.name,
      eventDate: ticket.event.startsAt?.toISOString() ?? null,
      ticketTypeName: ticket.ticketType.name,
      admits: ticket.ticketType.admits,
      checkedIn: ticket.status === 'checked_in',
      signedToken,
    }
  })

  return NextResponse.json({ tickets: result })
}
