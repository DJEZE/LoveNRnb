import { NextRequest, NextResponse } from 'next/server'
import { getTokenFromCookie, getSessionCustomer } from '@/lib/customer/auth'
import { getPrisma } from '@/lib/tickets/db'
import { loadSigningKeys, signTicketToken } from '@/lib/tickets/qr'
import { ConfigError } from '@/lib/tickets/config'

export const runtime = 'nodejs'

export async function GET(req: NextRequest) {
  const token = getTokenFromCookie(req.headers.get('cookie'))
  const customer = await getSessionCustomer(token)
  if (!customer) return NextResponse.json({ error: 'Not logged in' }, { status: 401 })

  const orderNumber = new URL(req.url).searchParams.get('order')

  const tickets = await getPrisma().ticket.findMany({
    where: orderNumber
      ? { order: { publicNumber: orderNumber, OR: [{ customerId: customer.id }, { email: customer.email }] }, status: { in: ['issued', 'checked_in'] } }
      : { order: { OR: [{ customerId: customer.id }, { email: customer.email }] }, status: { in: ['issued', 'checked_in'] } },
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
      status: ticket.status,
      ownerName: ticket.ownerName,
      issuedAt: ticket.issuedAt,
      checkedInAt: ticket.checkedInAt,
      signedToken,
      ticketType: { name: ticket.ticketType.name, admits: ticket.ticketType.admits },
      event: {
        id: ticket.eventId,
        name: ticket.event.name,
        slug: ticket.event.slug,
        startsAt: ticket.event.startsAt,
        venue: { name: ticket.event.venue.name, city: ticket.event.venue.city, state: ticket.event.venue.state },
      },
      order: { publicNumber: ticket.order.publicNumber },
    }
  })

  return NextResponse.json({ tickets: result })
}
