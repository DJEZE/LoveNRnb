import Link from 'next/link'
import { Bars, Card, NoAccess, PartnerShell, Stat, StatGrid, Table } from '@/components/partner/Shell'
import { partnerContext, withVenue } from '@/lib/partners/context'
import { fmtDate, loadVenueData, monthKey } from '@/lib/partners/data'
import { eventPhase } from '@/lib/partners/metrics'
import { formatUsd } from '@/lib/partners/revenue'

export const dynamic = 'force-dynamic'

export default async function PartnerOverview({ searchParams }: { searchParams: Promise<{ venue?: string }> }) {
  const sp = await searchParams
  const ctx = await partnerContext(sp.venue, '/partner')
  if ('denied' in ctx) return <NoAccess />
  const { events, summaries, finance, settlements } = await loadVenueData(ctx.venue.venueId, ctx.venue.capacity)
  const now = new Date()
  const s = [...summaries.values()]
  const sum = (k: 'ticketsSold' | 'paidTickets' | 'freeRsvps' | 'grossCents' | 'netCents' | 'refundCents' | 'checkedIn' | 'admitted') => s.reduce((a, x) => a + x[k], 0)
  const past = events.filter((e) => eventPhase(e, now) === 'past')
  const upcoming = events.filter((e) => eventPhase(e, now) === 'upcoming' || eventPhase(e, now) === 'live')
  const avgAttendance = past.length ? Math.round(past.reduce((a, e) => a + (summaries.get(e.id)?.admitted ?? 0), 0) / past.length) : 0
  const paidTickets = sum('paidTickets')
  const estimatedVenue = [...finance.values()].reduce((a, f) => a + (f.estimate?.venueTicketShareCents ?? 0), 0)
  const pending = settlements.filter((x) => x.status !== 'paid')
  const done = settlements.filter((x) => x.status === 'paid')
  const multi = ctx.venues.length > 1

  const byMonth = new Map<string, number>()
  for (const e of events) {
    const k = monthKey(e.startsAt, e.timeZone)
    byMonth.set(k, (byMonth.get(k) ?? 0) + (summaries.get(e.id)?.netCents ?? 0))
  }
  const months = [...byMonth.entries()].sort(([a], [b]) => a.localeCompare(b)).slice(-12)

  return (
    <PartnerShell ctx={ctx} active="/partner" title="Overview">
      <StatGrid>
        <Stat label="Events hosted" value={events.length} />
        <Stat label="Upcoming" value={upcoming.length} />
        <Stat label="Completed" value={past.length} />
        <Stat label="Tickets sold" value={sum('ticketsSold').toLocaleString()} />
        <Stat label="Paid tickets" value={paidTickets.toLocaleString()} />
        <Stat label="Free RSVPs" value={sum('freeRsvps').toLocaleString()} />
        <Stat label="Gross ticket revenue" value={formatUsd(sum('grossCents'))} hint="Ticket price after discounts" />
        <Stat label="Net ticket revenue" value={formatUsd(sum('netCents'))} hint="After refunds" />
        <Stat label="Avg ticket price" value={formatUsd(paidTickets ? Math.round(sum('netCents') / paidTickets) : 0)} />
        <Stat label="Refunds" value={formatUsd(sum('refundCents'))} />
        <Stat label="Checked in" value={sum('checkedIn').toLocaleString()} />
        <Stat label="Avg attendance" value={avgAttendance.toLocaleString()} hint="Per completed event" />
        <Stat label="Venue earnings (est.)" value={formatUsd(estimatedVenue)} hint="Ticket share, from your agreements" />
        <Stat label="Pending settlements" value={pending.length} hint={formatUsd(pending.reduce((a, x) => a + x.totalCents - x.paidCents, 0))} tone={pending.length ? 'warn' : undefined} />
        <Stat label="Completed settlements" value={done.length} hint={formatUsd(done.reduce((a, x) => a + x.totalCents, 0))} tone="good" />
      </StatGrid>

      <div className="mt-6 grid gap-4 lg:grid-cols-2">
        <Card title="Net ticket revenue by month">
          <Bars rows={months.map(([m, v]) => ({ label: m, value: v, display: formatUsd(v) }))} />
        </Card>
        <Card title="Tickets sold — recent events">
          <Bars rows={events.slice(0, 10).map((e) => ({ label: `${fmtDate(e.startsAt, e.timeZone)} · ${e.name}`, value: summaries.get(e.id)?.ticketsSold ?? 0 }))} />
        </Card>
      </div>

      <div className="mt-6">
        <Card title="Upcoming events" actions={<Link href={withVenue('/partner/events?phase=upcoming', ctx.venue.venueId, multi)} className="font-body text-xs text-zinc-400 underline">All events</Link>}>
          <Table
            head={['Event', 'Date', 'Sold', 'Remaining', 'Gross']}
            empty="No upcoming events yet"
            rows={[...upcoming].reverse().slice(0, 8).map((e) => {
              const x = summaries.get(e.id)
              return [
                <Link key="n" href={withVenue(`/partner/events/${e.id}`, ctx.venue.venueId, multi)} className="underline-offset-2 hover:underline">{e.name}</Link>,
                fmtDate(e.startsAt, e.timeZone),
                x?.ticketsSold ?? 0,
                x?.remaining ?? 0,
                formatUsd(x?.grossCents ?? 0),
              ]
            })}
          />
        </Card>
      </div>
    </PartnerShell>
  )
}
