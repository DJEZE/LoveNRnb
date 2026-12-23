import Link from 'next/link'
import { Badge, Card, NoAccess, PartnerShell, Stat, StatGrid, Table } from '@/components/partner/Shell'
import { EventFiltersForm } from '@/components/partner/Filters'
import { partnerContext, withVenue } from '@/lib/partners/context'
import { filterEvents, fmtDate, loadVenueData, type EventFilters } from '@/lib/partners/data'
import { EXTERNAL_KIND_LABEL, formatUsd } from '@/lib/partners/revenue'

export const dynamic = 'force-dynamic'

export default async function PartnerRevenue({ searchParams }: { searchParams: Promise<EventFilters & { venue?: string }> }) {
  const sp = await searchParams
  const ctx = await partnerContext(sp.venue, '/partner/revenue')
  if ('denied' in ctx) return <NoAccess />
  const multi = ctx.venues.length > 1
  const { events, summaries, finance, settlements } = await loadVenueData(ctx.venue.venueId, ctx.venue.capacity)
  const shown = filterEvents(events, sp)
  const ids = new Set(shown.map((e) => e.id))
  const series = [...new Set(events.map((e) => e.series).filter((s): s is string => !!s))].sort()

  let gross = 0, refunds = 0, online = 0, door = 0, fees = 0, extDoor = 0, bar = 0, barComm = 0, venueShare = 0, orgShare = 0, reported = 0, reconciled = 0
  for (const e of shown) {
    const x = summaries.get(e.id)
    const f = finance.get(e.id)
    if (!x) continue
    gross += x.grossCents; refunds += x.refundCents; online += x.onlineNetCents; door += x.doorNetCents
    if (f) {
      fees += f.figures.onlineProcessingFeeCents + f.figures.doorProcessingFeeCents
      extDoor += f.figures.externalDoor.reduce((a, d) => a + d.cents, 0)
      bar += f.figures.barSalesCents
      reported += f.figures.reportedCents
      reconciled += f.figures.reconciledCents
      barComm += f.estimate?.barCommissionCents ?? 0
      venueShare += f.estimate?.venueTicketShareCents ?? 0
      orgShare += f.estimate?.organizerTicketShareCents ?? 0
    }
  }
  const mine = settlements.filter((s) => ids.has(s.eventId))
  const paid = mine.filter((s) => s.status === 'paid')
  const open = mine.filter((s) => s.status !== 'paid')
  const owedTo = (list: typeof mine, party: string) => list.filter((s) => s.receivingParty === party).reduce((a, s) => a + s.totalCents - s.paidCents, 0)
  const qs = new URLSearchParams(Object.entries({ ...sp, report: 'revenue', venue: ctx.venue.venueId }).filter(([, v]) => v) as [string, string][])

  return (
    <PartnerShell ctx={ctx} active="/partner/revenue" title="Revenue" actions={<a href={`/api/partner/export?${qs}`} className="rounded-lg border border-zinc-700 px-3 py-2 font-body text-xs">Download CSV</a>}>
      <EventFiltersForm action="/partner/revenue" venueId={ctx.venue.venueId} multi={multi} values={sp} seriesOptions={series} />

      <h3 className="mb-2 font-body text-xs font-semibold uppercase tracking-[0.15em] text-zinc-400">Confirmed · collected through ticketing</h3>
      <StatGrid>
        <Stat label="Gross ticket sales" value={formatUsd(gross)} />
        <Stat label="Refund deductions" value={formatUsd(refunds)} />
        <Stat label="Online ticket revenue" value={formatUsd(online)} hint="Net of refunds" />
        <Stat label="Door ticket revenue" value={formatUsd(door)} hint="Tap to Pay at the door" />
        <Stat label="Processing fees" value={formatUsd(fees)} hint="Card fees on these sales" />
      </StatGrid>

      <h3 className="mb-2 mt-6 font-body text-xs font-semibold uppercase tracking-[0.15em] text-zinc-400">Reported · outside ticketing (entered by LoveNRnB)</h3>
      <StatGrid>
        <Stat label="Reported door revenue" value={formatUsd(extDoor)} hint="Cash / outside card readers" />
        <Stat label="Reported bar sales" value={formatUsd(bar)} />
        <Stat label="Awaiting reconciliation" value={formatUsd(reported)} tone={reported ? 'warn' : undefined} />
        <Stat label="Reconciled" value={formatUsd(reconciled)} tone="good" />
      </StatGrid>

      <h3 className="mb-2 mt-6 font-body text-xs font-semibold uppercase tracking-[0.15em] text-zinc-400">Estimated · from your agreements (not final until settled)</h3>
      <StatGrid>
        <Stat label="Net distributable" value={formatUsd([...finance.entries()].filter(([id]) => ids.has(id)).reduce((a, [, f]) => a + (f.estimate?.totalDistributableCents ?? 0), 0))} />
        <Stat label="Venue revenue share" value={formatUsd(venueShare)} />
        <Stat label="Organizer revenue share" value={formatUsd(orgShare)} />
        <Stat label="Bar commission" value={formatUsd(barComm)} hint="Owed to LoveNRnB" />
      </StatGrid>

      <h3 className="mb-2 mt-6 font-body text-xs font-semibold uppercase tracking-[0.15em] text-zinc-400">Settled</h3>
      <StatGrid>
        <Stat label="Pending payouts to venue" value={formatUsd(owedTo(open, 'Venue'))} tone="warn" />
        <Stat label="Outstanding owed by venue" value={formatUsd(owedTo(open, 'Fifty Hospitality'))} />
        <Stat label="Completed payouts" value={formatUsd(paid.reduce((a, s) => a + s.totalCents, 0))} tone="good" />
      </StatGrid>

      <div className="mt-6">
        <Card title="By event">
          <Table
            head={['Event', 'Date', 'Agreement', 'Online', 'Door', 'Reported door', 'Bar', 'Venue share', 'Bar comm.', 'Estimate']}
            rows={shown.map((e) => {
              const x = summaries.get(e.id)
              const f = finance.get(e.id)
              const est = f?.estimate
              return [
                <Link key="n" href={withVenue(`/partner/events/${e.id}`, ctx.venue.venueId, multi)} className="hover:underline">{e.name}</Link>,
                fmtDate(e.startsAt, e.timeZone),
                f?.agreement ? `${f.agreement.name} v${f.agreement.version}` : <Badge key="a">Not set</Badge>,
                formatUsd(x?.onlineNetCents ?? 0), formatUsd(x?.doorNetCents ?? 0),
                formatUsd(f?.figures.externalDoor.reduce((a, d) => a + d.cents, 0) ?? 0), formatUsd(f?.figures.barSalesCents ?? 0),
                est ? formatUsd(est.venueTicketShareCents) : '—', est ? formatUsd(est.barCommissionCents) : '—',
                est ? `${est.netToVenueCents >= 0 ? 'To venue' : 'From venue'} ${formatUsd(est.totalCents)}` : '—',
              ]
            })}
          />
        </Card>
      </div>

      <div className="mt-6">
        <Card title="Reported figures">
          <Table
            head={['Event', 'Type', 'Amount', 'Held by', 'Status']}
            empty="No outside figures reported yet"
            rows={shown.flatMap((e) => (finance.get(e.id)?.external ?? []).map((x) => [
              e.name, EXTERNAL_KIND_LABEL[x.kind] ?? x.kind, formatUsd(x.amountCents), x.collectedBy === 'venue' ? ctx.venue.name : 'LoveNRnB',
              <Badge key="s" tone={x.status === 'reconciled' ? 'good' : 'warn'}>{x.status === 'reconciled' ? 'Reconciled' : 'Reported'}</Badge>,
            ]))}
          />
        </Card>
      </div>
      <p className="mt-3 font-body text-xs text-zinc-500">Ticket amounts are ticket prices after discounts. Booking fees charged to buyers are not part of the shared revenue and are not shown.</p>
    </PartnerShell>
  )
}
