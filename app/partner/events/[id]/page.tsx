import Link from 'next/link'
import { notFound } from 'next/navigation'
import { Badge, Bars, Card, Columns, NoAccess, PartnerShell, Stat, StatGrid, Table } from '@/components/partner/Shell'
import { partnerEvent } from '@/lib/partners/access'
import { partnerContext, withVenue } from '@/lib/partners/context'
import { fmtDate, fmtTime, pctLabel } from '@/lib/partners/data'
import { eventPhase, loadEventSummaries, loadVenueEvents, loadVenueFinance } from '@/lib/partners/metrics'
import { formatUsd } from '@/lib/partners/revenue'

export const dynamic = 'force-dynamic'

export default async function PartnerEvent({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ venue?: string }> }) {
  const [{ id }, sp] = await Promise.all([params, searchParams])
  const ctx = await partnerContext(sp.venue, `/partner/events/${id}`)
  if ('denied' in ctx) return <NoAccess />
  const allowed = await partnerEvent(ctx.session, id)
  if (!allowed || allowed.venueId !== ctx.venue.venueId) notFound()
  const event = (await loadVenueEvents(ctx.venue.venueId)).find((e) => e.id === id)
  if (!event) notFound()
  const summaries = await loadEventSummaries([event], ctx.venue.capacity)
  const x = summaries.get(id)!
  const fin = (await loadVenueFinance(ctx.venue.venueId, [event], summaries)).get(id)
  const phase = eventPhase(event)
  const multi = ctx.venues.length > 1
  const hours = Array.from({ length: 24 }, (_, h) => `${((h + 11) % 12) + 1}${h < 12 ? 'a' : 'p'}`)

  return (
    <PartnerShell
      ctx={ctx}
      active="/partner/events"
      title={event.name}
      actions={
        <div className="flex gap-2">
          {phase === 'live' && <Link href={withVenue(`/partner/events/${id}/live`, ctx.venue.venueId, multi)} className="rounded-lg bg-[#CC0000] px-3 py-2 font-body text-xs font-semibold">Live monitor</Link>}
          <a href={`/api/partner/export?report=event&event=${id}&venue=${ctx.venue.venueId}`} className="rounded-lg border border-zinc-700 px-3 py-2 font-body text-xs">Download CSV</a>
        </div>
      }
    >
      <div className="mb-5 flex flex-wrap items-center gap-3 font-body text-sm text-zinc-400">
        <span>{fmtDate(event.startsAt, event.timeZone)} · {fmtTime(event.startsAt, event.timeZone)}</span>
        {event.series && <Badge>{event.series}</Badge>}
        <Badge tone={phase === 'live' ? 'live' : phase === 'past' ? 'good' : phase === 'cancelled' ? 'bad' : 'neutral'}>{phase === 'live' ? 'Live now' : phase}</Badge>
        <span>{event.agePolicy || `${event.ageMinimum}+`}</span>
      </div>
      <StatGrid>
        <Stat label="Tickets sold" value={x.ticketsSold} />
        <Stat label="Gross ticket revenue" value={formatUsd(x.grossCents)} />
        <Stat label="Net ticket revenue" value={formatUsd(x.netCents)} hint="After refunds" />
        <Stat label="Paid tickets" value={x.paidTickets} />
        <Stat label="Free RSVPs" value={x.freeRsvps} />
        <Stat label="Complimentary" value={x.compTickets} />
        <Stat label="Inventory left" value={x.remaining} hint={`of ${x.inventory}`} />
        <Stat label="Avg purchase" value={formatUsd(x.avgOrderCents)} />
        <Stat label="Orders" value={x.orders} />
        <Stat label="Refunds" value={formatUsd(x.refundCents)} />
        <Stat label="Checked in" value={x.checkedIn} hint={`${x.admitted} people admitted`} />
        <Stat label="Paid check-in rate" value={pctLabel(x.paidCheckinRate)} />
        <Stat label="RSVP conversion" value={pctLabel(x.rsvpConversionRate)} hint="Free RSVPs that showed up" />
        <Stat label="No-show rate" value={pctLabel(x.noShowRate)} hint={phase === 'past' ? undefined : 'After the event ends'} />
        <Stat label="Capacity used" value={pctLabel(x.capacityUsedPct)} hint={x.capacity ? `Capacity ${x.capacity}` : 'Capacity not set'} />
      </StatGrid>

      <div className="mt-6 grid gap-4 lg:grid-cols-2">
        <Card title="Sales by ticket type">
          <Bars rows={x.byTier.map((t) => ({ label: t.name, value: t.sold }))} />
        </Card>
        <Card title="Revenue by ticket type">
          <Bars rows={x.byTier.map((t) => ({ label: t.name, value: t.revenueCents, display: formatUsd(t.revenueCents) }))} />
        </Card>
        <Card title="Daily ticket sales">
          <Bars rows={x.daily.slice(-21).map((d) => ({ label: d.day, value: d.tickets }))} />
        </Card>
        <Card title="Sales by hour of day">
          <Columns values={x.hourly} labels={hours} />
        </Card>
        <Card title="Check-ins over time">
          <Bars rows={x.checkinsOverTime.map((c) => ({ label: c.label, value: c.count }))} empty="No check-ins yet" />
        </Card>
        <Card title="Ticket types">
          <Table
            head={['Type', 'Price', 'Sold', 'Left', 'Checked in', 'Revenue']}
            rows={x.byTier.map((t) => [t.name, t.priceCents ? formatUsd(t.priceCents) : t.class === 'comp' ? 'Comp' : 'Free', t.sold, t.remaining, t.checkedIn, formatUsd(t.revenueCents)])}
          />
        </Card>
      </div>

      {fin?.estimate && (
        <div className="mt-6">
          <Card title={`Estimated split · ${fin.agreement?.name ?? ''}`} actions={<Link href={withVenue('/partner/revenue', ctx.venue.venueId, multi)} className="font-body text-xs text-zinc-400 underline">Revenue</Link>}>
            <StatGrid>
              <Stat label="Venue ticket share" value={formatUsd(fin.estimate.venueTicketShareCents)} />
              <Stat label="Bar commission" value={formatUsd(fin.estimate.barCommissionCents)} />
              <Stat label={fin.estimate.netToVenueCents >= 0 ? 'Owed to venue' : 'Owed by venue'} value={formatUsd(fin.estimate.totalCents)} hint="Estimate until settled" tone="warn" />
            </StatGrid>
          </Card>
        </div>
      )}
    </PartnerShell>
  )
}
