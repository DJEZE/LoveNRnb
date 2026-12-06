import Link from 'next/link'
import { auth, currentUser } from '@clerk/nextjs/server'
import { getPrisma } from '@/lib/tickets/db'
import { loadSigningKeys, signTicketToken } from '@/lib/tickets/qr'
import { ConfigError } from '@/lib/tickets/config'
import { formatChicagoDate } from '@/lib/tickets/zoned-time'
import { TicketCard } from '@/components/account/TicketCard'

export const dynamic = 'force-dynamic'

type Ticket = {
  id: string
  orderPublicNumber: string
  eventName: string
  eventDate: string | null
  ticketTypeName: string
  admits: number
  signedToken: string | null
}

type GroupedEvent = {
  eventName: string
  eventDate: string | null
  tickets: Ticket[]
}

function groupByEvent(tickets: Ticket[]): GroupedEvent[] {
  const map = new Map<string, GroupedEvent>()
  for (const t of tickets) {
    const key = `${t.eventName}__${t.eventDate}`
    if (!map.has(key)) map.set(key, { eventName: t.eventName, eventDate: t.eventDate, tickets: [] })
    map.get(key)!.tickets.push(t)
  }
  return Array.from(map.values())
}

async function getTickets(): Promise<Ticket[]> {
  const { userId } = await auth()
  if (!userId) return []

  const user = await currentUser()
  const email = user?.emailAddresses[0]?.emailAddress ?? ''

  const tickets = await getPrisma().ticket.findMany({
    where: {
      order: { OR: [{ clerkUserId: userId }, { email }] },
      status: { in: ['issued', 'checked_in'] },
    },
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

  return tickets.map((ticket) => {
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
}

export default async function TicketsPage() {
  const tickets = await getTickets()
  const groups = groupByEvent(tickets)

  return (
    <div className="px-5 pt-6 pb-10">
      <div className="mb-8">
        <p className="font-body text-xs uppercase tracking-[0.2em] text-zinc-500 mb-1">My Account</p>
        <h1 className="font-display font-black uppercase text-3xl text-white leading-tight">My Tickets</h1>
      </div>

      {groups.length === 0 && (
        <div className="bg-zinc-900 border border-zinc-800 rounded-2xl px-5 py-10 max-w-2xl text-center">
          <p className="font-display font-black uppercase text-2xl text-white mb-2">No tickets yet</p>
          <p className="font-body text-sm text-zinc-500 mb-6">When you buy tickets they&apos;ll show up here.</p>
          <Link
            href="/"
            className="inline-flex items-center h-10 px-6 font-body text-xs font-semibold uppercase tracking-[0.15em] text-white bg-[#CC0000] hover:bg-red-700 transition-colors"
          >
            Browse Events
          </Link>
        </div>
      )}

      {groups.length > 0 && (
        <div className="space-y-8 max-w-2xl">
          {groups.map((group) => {
            const dateLabel = group.eventDate
              ? formatChicagoDate(new Date(group.eventDate), { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' })
              : null
            return (
              <div key={`${group.eventName}__${group.eventDate}`}>
                <div className="mb-3">
                  <h2 className="font-display font-black uppercase text-white text-xl leading-tight">{group.eventName}</h2>
                  {dateLabel && <p className="font-body text-xs text-zinc-500 mt-0.5">{dateLabel}</p>}
                </div>
                <div className="space-y-3">
                  {group.tickets.map((ticket) => (
                    <TicketCard key={ticket.id} ticket={ticket} />
                  ))}
                </div>
              </div>
            )
          })}
        </div>
      )}
    </div>
  )
}
