import Link from 'next/link'
import { Badge, Card, NoAccess, PartnerShell, Table } from '@/components/partner/Shell'
import { EventFiltersForm } from '@/components/partner/Filters'
import { partnerContext, withVenue } from '@/lib/partners/context'
import { filterEvents, fmtDate, fmtTime, loadVenueData, pctLabel, type EventFilters } from '@/lib/partners/data'
import { eventPhase } from '@/lib/partners/metrics'
import { formatUsd } from '@/lib/partners/revenue'

export const dynamic = 'force-dynamic'

const PHASE_TONE = { upcoming: 'neutral', live: 'live', past: 'good', cancelled: 'bad' } as const

export default async function PartnerEvents({ searchParams }: { searchParams: Promise<EventFilters & { venue?: string }> }) {
  const sp = await searchParams
  const ctx = await partnerContext(sp.venue, '/partner/events')
  if ('denied' in ctx) return <NoAccess />
  const multi = ctx.venues.length > 1
  const { events, summaries } = await loadVenueData(ctx.venue.venueId, ctx.venue.capacity)
  const shown = filterEvents(events, sp)
  const series = [...new Set(events.map((e) => e.series).filter((s): s is string => !!s))].sort()
  const qs = new URLSearchParams(Object.entries({ ...sp, report: 'events', venue: ctx.venue.venueId }).filter(([, v]) => v) as [string, string][])

  return (
    <PartnerShell ctx={ctx} active="/partner/events" title="Events" actions={<a href={`/api/partner/export?${qs}`} className="rounded-lg border border-zinc-700 px-3 py-2 font-body text-xs">Download CSV</a>}>
      <EventFiltersForm action="/partner/events" venueId={ctx.venue.venueId} multi={multi} values={sp} seriesOptions={series} />
      <Card>
        <Table
          head={['', 'Event', 'Date', 'Time', 'Series', 'Status', 'Capacity', 'Sold', 'Available', 'Gross', 'Check-ins', '% sold']}
          empty="No events match"
          rows={shown.map((e) => {
            const x = summaries.get(e.id)
            const phase = eventPhase(e)
            return [
              e.imageUrl
                // eslint-disable-next-line @next/next/no-img-element
                ? <img key="i" src={e.imageUrl} alt="" className="h-12 w-9 rounded object-cover" />
                : <div key="i" className="h-12 w-9 rounded bg-zinc-800" />,
              <Link key="n" href={withVenue(`/partner/events/${e.id}`, ctx.venue.venueId, multi)} className="font-semibold hover:underline">{e.name}</Link>,
              fmtDate(e.startsAt, e.timeZone),
              fmtTime(e.startsAt, e.timeZone),
              e.series ?? '—',
              <Badge key="s" tone={PHASE_TONE[phase]}>{phase === 'live' ? 'Live now' : phase[0].toUpperCase() + phase.slice(1)}</Badge>,
              x?.capacity ?? '—',
              x?.ticketsSold ?? 0,
              x?.remaining ?? 0,
              formatUsd(x?.grossCents ?? 0),
              x?.checkedIn ?? 0,
              pctLabel(x?.soldPct ?? null),
            ]
          })}
        />
      </Card>
      <p className="mt-3 font-body text-xs text-zinc-500">Every event LoveNRnB books at {ctx.venue.name} appears here automatically. This view is read-only.</p>
    </PartnerShell>
  )
}
