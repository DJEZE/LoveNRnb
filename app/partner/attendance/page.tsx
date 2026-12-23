import Link from 'next/link'
import { Bars, Card, NoAccess, PartnerShell, Stat, StatGrid, Table } from '@/components/partner/Shell'
import { EventFiltersForm } from '@/components/partner/Filters'
import { partnerContext, withVenue } from '@/lib/partners/context'
import { filterEvents, fmtDate, loadVenueData, pctLabel, type EventFilters } from '@/lib/partners/data'
import { eventPhase } from '@/lib/partners/metrics'

export const dynamic = 'force-dynamic'

export default async function PartnerAttendance({ searchParams }: { searchParams: Promise<EventFilters & { venue?: string }> }) {
  const sp = await searchParams
  const ctx = await partnerContext(sp.venue, '/partner/attendance')
  if ('denied' in ctx) return <NoAccess />
  const multi = ctx.venues.length > 1
  const { events, summaries } = await loadVenueData(ctx.venue.venueId, ctx.venue.capacity)
  const shown = filterEvents(events, sp)
  const series = [...new Set(events.map((e) => e.series).filter((s): s is string => !!s))].sort()
  const past = shown.filter((e) => eventPhase(e) === 'past')
  const total = (k: 'admitted' | 'checkedIn' | 'ticketsSold') => shown.reduce((a, e) => a + (summaries.get(e.id)?.[k] ?? 0), 0)
  const qs = new URLSearchParams(Object.entries({ ...sp, report: 'attendance', venue: ctx.venue.venueId }).filter(([, v]) => v) as [string, string][])
  const live = shown.find((e) => eventPhase(e) === 'live')

  return (
    <PartnerShell ctx={ctx} active="/partner/attendance" title="Attendance" actions={<a href={`/api/partner/export?${qs}`} className="rounded-lg border border-zinc-700 px-3 py-2 font-body text-xs">Download CSV</a>}>
      {live && (
        <Link href={withVenue(`/partner/events/${live.id}/live`, ctx.venue.venueId, multi)} className="mb-5 flex items-center justify-between rounded-2xl bg-[#CC0000] px-5 py-4 font-body text-sm font-semibold">
          <span>{live.name} is live now</span><span>Open live monitor →</span>
        </Link>
      )}
      <EventFiltersForm action="/partner/attendance" venueId={ctx.venue.venueId} multi={multi} values={sp} seriesOptions={series} />
      <StatGrid>
        <Stat label="People admitted" value={total('admitted').toLocaleString()} />
        <Stat label="Tickets checked in" value={total('checkedIn').toLocaleString()} />
        <Stat label="Avg attendance" value={past.length ? Math.round(past.reduce((a, e) => a + (summaries.get(e.id)?.admitted ?? 0), 0) / past.length).toLocaleString() : '—'} hint="Completed events" />
        <Stat label="Check-in rate" value={pctLabel(total('ticketsSold') ? Math.round((total('checkedIn') / total('ticketsSold')) * 1000) / 10 : null)} />
        <Stat label="Venue capacity" value={ctx.venue.capacity ?? '—'} hint={ctx.venue.agePolicy ?? undefined} />
      </StatGrid>
      <div className="mt-6">
        <Card title="Admitted per event">
          <Bars rows={shown.slice(0, 20).map((e) => ({ label: `${fmtDate(e.startsAt, e.timeZone)} · ${e.name}`, value: summaries.get(e.id)?.admitted ?? 0 }))} />
        </Card>
      </div>
      <div className="mt-6">
        <Card>
          <Table
            head={['Event', 'Date', 'Tickets', 'Checked in', 'Admitted', 'Paid rate', 'RSVP rate', 'No-show', 'Capacity used']}
            rows={shown.map((e) => {
              const x = summaries.get(e.id)
              return [
                <Link key="n" href={withVenue(`/partner/events/${e.id}`, ctx.venue.venueId, multi)} className="hover:underline">{e.name}</Link>,
                fmtDate(e.startsAt, e.timeZone), x?.ticketsSold ?? 0, x?.checkedIn ?? 0, x?.admitted ?? 0,
                pctLabel(x?.paidCheckinRate ?? null), pctLabel(x?.rsvpConversionRate ?? null), pctLabel(x?.noShowRate ?? null), pctLabel(x?.capacityUsedPct ?? null),
              ]
            })}
          />
        </Card>
      </div>
    </PartnerShell>
  )
}
