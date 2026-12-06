import { NextRequest, NextResponse } from 'next/server'
import { auth, currentUser } from '@clerk/nextjs/server'
import { getPrisma } from '@/lib/tickets/db'
import { loadSigningKeys, signTicketToken } from '@/lib/tickets/qr'
import { ConfigError } from '@/lib/tickets/config'

export const runtime = 'nodejs'

export async function GET(req: NextRequest) {
  const { userId } = await auth()
  if (!userId) return NextResponse.json({ error: 'Not logged in' }, { status: 401 })

  const user = await currentUser()
  const email = user?.emailAddresses[0]?.emailAddress ?? ''
  const orderNumber = new URL(req.url).searchParams.get('order')

  const tickets = await getPrisma().ticket.findMany({
    where: orderNumber
      ? { order: { publicNumber: orderNumber, OR: [{ clerkUserId: userId }, { email }] }, status: { in: ['issued', 'checked_in'] } }
      : { order: { OR: [{ clerkUserId: userId }, { email }] }, status: { in: ['issued', 'checked_in'] } },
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
      signedToken,
    }
  })

  return NextResponse.json({ tickets: result })
}
