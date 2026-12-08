import Link from 'next/link'
import { requireAdminPage } from '@/lib/admin/page-guard'
import { getPrisma } from '@/lib/tickets/db'
import { formatCents } from '@/lib/tickets/money'
import { formatChicagoDate } from '@/lib/tickets/zoned-time'

export const dynamic = 'force-dynamic'

export default async function AdminAnalyticsPage() {
  await requireAdminPage()
  const prisma = getPrisma()

  const events = await prisma.event.findMany({
    orderBy: { startsAt: 'desc' },
    include: {
      venue: { select: { name: true, city: true, state: true } },
      ticketTypes: { select: { soldCount: true, inventoryCap: true } },
    },
  })

  const eventIds = events.map((e) => e.id)

  const [orders, refunds, checkIns] = await Promise.all([
    prisma.order.findMany({
      where: { eventId: { in: eventIds }, status: { in: ['paid', 'partially_refunded', 'refunded'] } },
      select: { eventId: true, totalCents: true, status: true },
    }),
    prisma.refund.findMany({
      where: { order: { eventId: { in: eventIds } } },
      select: { amountCents: true, order: { select: { eventId: true } } },
    }),
    prisma.ticket.findMany({
      where: { eventId: { in: eventIds }, status: 'checked_in' },
      select: { eventId: true },
    }),
  ])

  // Build per-event maps
  const revenueByEvent = new Map<string, number>()
  const refundsByEvent = new Map<string, number>()
  const checkInsByEvent = new Map<string, number>()

  for (const o of orders) {
    revenueByEvent.set(o.eventId, (revenueByEvent.get(o.eventId) ?? 0) + o.totalCents)
  }
  for (const r of refunds) {
    const eid = r.order.eventId
    refundsByEvent.set(eid, (refundsByEvent.get(eid) ?? 0) + r.amountCents)
  }
  for (const t of checkIns) {
    checkInsByEvent.set(t.eventId, (checkInsByEvent.get(t.eventId) ?? 0) + 1)
  }

  // Aggregate totals
  let totalGrossRevenue = 0
  let totalNetRevenue = 0
  let totalTicketsSold = 0
  let totalCheckIns = 0

  const rows = events.map((event) => {
    const gross = revenueByEvent.get(event.id) ?? 0
    const refunded = refundsByEvent.get(event.id) ?? 0
    const net = gross - refunded
    const sold = event.ticketTypes.reduce((s, t) => s + t.soldCount, 0)
    const capacity = event.ticketTypes.reduce((s, t) => s + t.inventoryCap, 0)
    const ins = checkInsByEvent.get(event.id) ?? 0

    totalGrossRevenue += gross
    totalNetRevenue += net
    totalTicketsSold += sold
    totalCheckIns += ins

    return { event, gross, net, refunded, sold, capacity, ins }
  })

  const statCards = [
    { label: 'Gross Revenue', value: formatCents(totalGrossRevenue) },
    { label: 'Net Revenue', value: formatCents(totalNetRevenue) },
    { label: 'Tickets Sold', value: totalTicketsSold.toLocaleString() },
    { label: 'Check-ins', value: totalCheckIns.toLocaleString() },
  ]

  return (
    <div className="p-8">
      <h1 className="text-xl font-bold text-white mb-6">Analytics</h1>

      {/* Stat cards */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-10">
        {statCards.map((s) => (
          <div key={s.label} className="bg-zinc-900 border border-zinc-800 p-5 rounded">
            <p className="text-xs text-zinc-500 uppercase tracking-widest mb-1">{s.label}</p>
            <p className="text-2xl font-bold text-white">{s.value}</p>
          </div>
        ))}
      </div>

      {/* Per-event breakdown */}
      <h2 className="text-sm font-semibold text-zinc-400 uppercase tracking-widest mb-4">By Event</h2>
      {rows.length === 0 ? (
        <p className="text-zinc-500 text-sm">No events yet.</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead>
              <tr className="border-b border-zinc-800 text-zinc-400 text-xs uppercase tracking-wider">
                <th className="pb-3 pr-6">Event</th>
                <th className="pb-3 pr-6">Date</th>
                <th className="pb-3 pr-6">Venue</th>
                <th className="pb-3 pr-4 text-right">Sold / Cap</th>
                <th className="pb-3 pr-4 text-right">Check-ins</th>
                <th className="pb-3 pr-4 text-right">Gross</th>
                <th className="pb-3 text-right">Net</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-800">
              {rows.map(({ event, gross, net, sold, capacity, ins }) => (
                <tr key={event.id} className="hover:bg-zinc-900/50 transition-colors">
                  <td className="py-3 pr-6">
                    <Link href={`/admin/events/${event.id}`} className="text-white hover:text-[#CC0000] font-medium">
                      {event.name}
                    </Link>
                  </td>
                  <td className="py-3 pr-6 text-zinc-400">
                    {formatChicagoDate(new Date(event.startsAt))}
                  </td>
                  <td className="py-3 pr-6 text-zinc-400">
                    {event.venue ? `${event.venue.city}, ${event.venue.state}` : '—'}
                  </td>
                  <td className="py-3 pr-4 text-right text-zinc-300">
                    {sold.toLocaleString()}
                    {capacity > 0 && (
                      <span className="text-zinc-500"> / {capacity.toLocaleString()}</span>
                    )}
                  </td>
                  <td className="py-3 pr-4 text-right text-zinc-300">{ins.toLocaleString()}</td>
                  <td className="py-3 pr-4 text-right text-zinc-300">{formatCents(gross)}</td>
                  <td className="py-3 text-right">
                    <span className={net >= 0 ? 'text-green-400' : 'text-red-400'}>
                      {formatCents(net)}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr className="border-t border-zinc-700 text-xs font-semibold text-zinc-400 uppercase tracking-wider">
                <td className="pt-3 pr-6" colSpan={3}>Total</td>
                <td className="pt-3 pr-4 text-right text-white">{totalTicketsSold.toLocaleString()}</td>
                <td className="pt-3 pr-4 text-right text-white">{totalCheckIns.toLocaleString()}</td>
                <td className="pt-3 pr-4 text-right text-white">{formatCents(totalGrossRevenue)}</td>
                <td className="pt-3 text-right text-green-400">{formatCents(totalNetRevenue)}</td>
              </tr>
            </tfoot>
          </table>
        </div>
      )}
    </div>
  )
}
