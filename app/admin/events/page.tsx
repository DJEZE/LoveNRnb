import Link from 'next/link'
import { getPrisma } from '@/lib/tickets/db'
import { formatCents } from '@/lib/tickets/money'

export const dynamic = 'force-dynamic'

export default async function AdminEventsPage() {
  const events = await getPrisma().event.findMany({
    orderBy: { startsAt: 'desc' },
    include: {
      venue: { select: { name: true, city: true, state: true, timezone: true } },
      ticketTypes: { select: { soldCount: true } },
      orders: {
        where: { status: { in: ['paid', 'partially_refunded'] } },
        select: { totalCents: true },
      },
    },
  })

  return (
    <div className="p-8">
      <div className="flex items-center justify-between mb-6">
        <h1 className="text-xl font-bold text-white">Events</h1>
        <div className="flex flex-wrap gap-2">
          <Link
            href="/admin/scan"
            className="inline-flex h-11 items-center bg-white px-4 text-sm font-semibold text-black"
          >
            Open scanner
          </Link>
          <Link
            href="/admin/events/new"
            className="bg-[#CC0000] text-white px-4 py-2 text-sm uppercase tracking-wider hover:bg-red-700 transition-colors"
          >
            + New event
          </Link>
        </div>
      </div>

      {events.length === 0 ? (
        <p className="text-zinc-500 text-sm">No events yet. Create your first event.</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead>
              <tr className="border-b border-zinc-800 text-zinc-400 text-xs uppercase tracking-wider">
                <th className="pb-3 pr-6">Event</th>
                <th className="pb-3 pr-6">Date</th>
                <th className="pb-3 pr-6">Venue</th>
                <th className="pb-3 pr-6">Status</th>
                <th className="pb-3 pr-6 text-right">Sold</th>
                <th className="pb-3 text-right">Revenue</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-800">
              {events.map((event) => {
                const sold = event.ticketTypes.reduce((s, t) => s + t.soldCount, 0)
                const revenue = event.orders.reduce((s, o) => s + o.totalCents, 0)
                return (
                  <tr key={event.id} className="hover:bg-zinc-900/50 transition-colors">
                    <td className="py-3 pr-6">
                      <Link href={`/admin/events/${event.id}`} className="text-white hover:text-[#CC0000] font-medium">
                        {event.name}
                      </Link>
                    </td>
                    <td className="py-3 pr-6 text-zinc-400">
                      {new Date(event.startsAt).toLocaleDateString('en-US', {
                        month: 'short', day: 'numeric', year: 'numeric',
                        timeZone: event.venue?.timezone ?? 'America/Chicago',
                      })}
                    </td>
                    <td className="py-3 pr-6 text-zinc-400">
                      {event.venue ? `${event.venue.name}, ${event.venue.city}` : '—'}
                    </td>
                    <td className="py-3 pr-6">
                      <span className={`inline-block px-2 py-0.5 text-xs rounded-full font-medium ${
                        event.status === 'published'
                          ? 'bg-green-900/50 text-green-400 border border-green-800'
                          : 'bg-zinc-800 text-zinc-400 border border-zinc-700'
                      }`}>
                        {event.status}
                      </span>
                    </td>
                    <td className="py-3 pr-6 text-right text-zinc-300">{sold}</td>
                    <td className="py-3 text-right text-zinc-300">{formatCents(revenue)}</td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
}
