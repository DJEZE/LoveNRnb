import Link from 'next/link'
import { auth } from '@clerk/nextjs/server'
import { readClerkProfile } from '@/lib/accounts/session'
import { linkVerifiedOrders, viewerForClerkUser } from '@/lib/accounts/sync'
import { listOwnedTickets } from '@/lib/tickets/owned-tickets'
import { listIncomingTransfers } from '@/lib/tickets/transfer'
import { formatChicagoDate } from '@/lib/tickets/zoned-time'
import { TicketCard } from '@/components/account/TicketCard'
import { IncomingTransfers } from '@/components/tickets/IncomingTransfers'

export const dynamic = 'force-dynamic'

type Ticket = {
  id: string
  orderPublicNumber: string
  eventName: string
  eventDate: string | null
  ticketTypeName: string
  admits: number
  checkedIn: boolean
  signedToken: string | null
  applePassUrl: string | null
  pendingTransfer: boolean
  hostedBy?: string | null
  venueLabel?: string | null
}

type GroupedEvent = {
  eventName: string
  eventDate: string | null
  hostedBy?: string | null
  venueLabel?: string | null
  tickets: Ticket[]
}

function groupByEvent(tickets: Ticket[]): GroupedEvent[] {
  const map = new Map<string, GroupedEvent>()
  for (const t of tickets) {
    const key = `${t.eventName}__${t.eventDate}`
    if (!map.has(key)) map.set(key, { eventName: t.eventName, eventDate: t.eventDate, hostedBy: t.hostedBy, venueLabel: t.venueLabel, tickets: [] })
    map.get(key)!.tickets.push(t)
  }
  return Array.from(map.values())
}

export default async function TicketsPage() {
  let groups: GroupedEvent[] = []
  let incoming: { id: string; eventName: string; ticketName: string; fromEmail: string }[] = []
  let errorMsg: string | null = null

  try {
    const { userId } = await auth()
    if (userId) {
      const viewer = await viewerForClerkUser(userId)
      if (viewer.deleted) {
        groups = []
      } else {
        const profile = await readClerkProfile()
        const email = profile?.primaryEmailVerified ? profile.primaryEmail : null
        if (email && viewer.customerId) {
          await linkVerifiedOrders(viewer.customerId, userId, email)
        }
        const tickets = email ? await listOwnedTickets(email) : []
        incoming = email ? await listIncomingTransfers(email) : []
        groups = groupByEvent(tickets)
      }
    }
  } catch (err) {
    errorMsg = err instanceof Error ? err.message : String(err)
  }

  return (
    <div className="px-5 pt-6 pb-10">
      <div className="mb-8">
        <p className="font-body text-xs uppercase tracking-[0.2em] text-zinc-500 mb-1">My Account</p>
        <h1 className="font-display font-black uppercase text-3xl text-white leading-tight">My Tickets</h1>
      </div>

      <IncomingTransfers transfers={incoming} />

      {errorMsg && (
        <div className="bg-zinc-900 border border-red-900/50 rounded-2xl px-5 py-6 max-w-2xl">
          <p className="font-body text-sm text-red-400 mb-1">Could not load tickets.</p>
          <p className="font-body text-xs text-zinc-500">{errorMsg}</p>
        </div>
      )}

      {!errorMsg && groups.length === 0 && (
        <div className="bg-zinc-900 border border-zinc-800 rounded-2xl px-5 py-10 max-w-2xl text-center">
          <p className="font-display font-black uppercase text-2xl text-white mb-2">No tickets yet</p>
          <p className="font-body text-sm text-zinc-500 mb-6">When you buy tickets they&apos;ll show up here. A verified email that matches the purchase is enough — an order number is not.</p>
          <Link
            href="/events"
            className="inline-flex items-center h-10 px-6 font-body text-xs font-semibold uppercase tracking-[0.15em] text-white bg-[#CC0000] hover:bg-red-700 transition-colors"
          >
            Browse Events
          </Link>
          <Link
            href="/find-tickets"
            className="ml-3 inline-flex items-center h-10 px-6 font-body text-xs font-semibold uppercase tracking-[0.15em] text-white border border-white/30 hover:bg-white hover:text-black transition-colors"
          >
            Find tickets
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
                  {group.hostedBy && <p className="font-body text-xs text-zinc-300 mt-0.5">{group.hostedBy}</p>}
                  {group.venueLabel && <p className="font-body text-xs text-zinc-500 mt-0.5">{group.venueLabel}</p>}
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
