import { Bars, Card, NoAccess, PartnerShell, Stat, StatGrid, Table } from '@/components/partner/Shell'
import { EventFiltersForm } from '@/components/partner/Filters'
import { partnerContext } from '@/lib/partners/context'
import { filterEvents, loadVenueData, type EventFilters } from '@/lib/partners/data'
import { formatUsd } from '@/lib/partners/revenue'

export const dynamic = 'force-dynamic'

export default async function PartnerTickets({ searchParams }: { searchParams: Promise<EventFilters & { venue?: string }> }) {
  const sp = await searchParams
  const ctx = await partnerContext(sp.venue, '/partner/tickets')
  if ('denied' in ctx) return <NoAccess />
  const { events, summaries } = await loadVenueData(ctx.venue.venueId, ctx.venue.capacity)
  const shown = filterEvents(events, sp)
  const series = [...new Set(events.map((e) => e.series).filter((s): s is string => !!s))].sort()

  // Ticket types are grouped by name across the selected events.
  const byType = new Map<string, { sold: number; revenueCents: number; checkedIn: number; events: number }>()
  let paid = 0, free = 0, comp = 0, net = 0, orders = 0
  for (const e of shown) {
    const x = summaries.get(e.id)
    if (!x) continue
    paid += x.paidTickets; free += x.freeRsvps; comp += x.compTickets; net += x.netCents; orders += x.paidOrders
    for (const t of x.byTier) {
      const row = byType.get(t.name) ?? { sold: 0, revenueCents: 0, checkedIn: 0, events: 0 }
      row.sold += t.sold; row.revenueCents += t.revenueCents; row.checkedIn += t.checkedIn; row.events += 1
      byType.set(t.name, row)
    }
  }
  const rows = [...byType.entries()].sort((a, b) => b[1].sold - a[1].sold)

  return (
    <PartnerShell ctx={ctx} active="/partner/tickets" title="Ticket Analytics">
      <EventFiltersForm action="/partner/tickets" venueId={ctx.venue.venueId} multi={ctx.venues.length > 1} values={sp} seriesOptions={series} />
      <StatGrid>
        <Stat label="Events" value={shown.length} />
        <Stat label="Paid tickets" value={paid.toLocaleString()} />
        <Stat label="Free RSVPs" value={free.toLocaleString()} />
        <Stat label="Complimentary" value={comp.toLocaleString()} />
        <Stat label="Avg purchase" value={formatUsd(orders ? Math.round(net / orders) : 0)} />
      </StatGrid>
      <div className="mt-6 grid gap-4 lg:grid-cols-2">
        <Card title="Tickets by type">
          <Bars rows={rows.map(([name, r]) => ({ label: name, value: r.sold }))} />
        </Card>
        <Card title="Revenue by type">
          <Bars rows={rows.map(([name, r]) => ({ label: name, value: r.revenueCents, display: formatUsd(r.revenueCents) }))} />
        </Card>
      </div>
      <div className="mt-6">
        <Card title="Ticket types">
          <Table head={['Ticket type', 'Events', 'Sold', 'Checked in', 'Revenue']} rows={rows.map(([name, r]) => [name, r.events, r.sold, r.checkedIn, formatUsd(r.revenueCents)])} />
        </Card>
      </div>
    </PartnerShell>
  )
}
