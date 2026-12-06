import Link from 'next/link'
import { auth, currentUser } from '@clerk/nextjs/server'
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

export default async function TicketsPage() {
  let groups: GroupedEvent[] = []
  let errorMsg: string | null = null

  console.error('[tickets] page render start')

  try {
    const { userId } = await auth()
    console.error('[tickets] auth userId:', userId ? 'found' : 'null')
    if (userId) {
      const user = await currentUser()
      const email = user?.emailAddresses[0]?.emailAddress ?? ''

      // Dynamic import avoids any build-time issues with db/crypto modules
      const { getPrisma } = await import('@/lib/tickets/db')
      const tickets = await getPrisma().ticket.findMany({
        where: {
          order: { OR: [{ clerkUserId: userId }, { email }] },
          status: { in: ['issued', 'checked_in'] },
        },
        include: {
          event: true,
          order: { select: { publicNumber: true } },
          ticketType: { select: { name: true, admits: true } },
        },
        orderBy: { issuedAt: 'desc' },
        take: 100,
      })

      // Sign tokens — if keys are unavailable, tokens are null (not an error)
      let signFn: ((tid: string, eid: string, v: number) => string | null) = () => null
      try {
        const { loadSigningKeys, signTicketToken } = await import('@/lib/tickets/qr')
        const keys = loadSigningKeys()
        signFn = (tid, eid, v) => {
          try {
            return signTicketToken({ tid, eid, v, kid: keys.kid }, keys)
          } catch {
            return null
          }
        }
      } catch { /* signing keys not configured — QR codes disabled */ }

      groups = groupByEvent(
        tickets.map((t) => ({
          id: t.id,
          orderPublicNumber: t.order.publicNumber,
          eventName: t.event.name,
          eventDate: t.event.startsAt?.toISOString() ?? null,
          ticketTypeName: t.ticketType.name,
          admits: t.ticketType.admits,
          signedToken: signFn(t.id, t.eventId, t.tokenVersion),
        }))
      )
    }
  } catch (err) {
    console.error('[tickets] CAUGHT ERROR:', err)
    errorMsg = err instanceof Error ? err.message : String(err)
  }

  console.error('[tickets] render: errorMsg=', errorMsg, 'groups=', groups.length)

  return (
    <div className="px-5 pt-6 pb-10">
      <div className="mb-8">
        <p className="font-body text-xs uppercase tracking-[0.2em] text-zinc-500 mb-1">My Account</p>
        <h1 className="font-display font-black uppercase text-3xl text-white leading-tight">My Tickets</h1>
      </div>

      {errorMsg && (
        <div className="bg-zinc-900 border border-red-900/50 rounded-2xl px-5 py-6 max-w-2xl">
          <p className="font-body text-sm text-red-400 mb-1">Could not load tickets.</p>
          <p className="font-body text-xs text-zinc-500">{errorMsg}</p>
        </div>
      )}

      {!errorMsg && groups.length === 0 && (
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

      {!errorMsg && groups.length > 0 && (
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
