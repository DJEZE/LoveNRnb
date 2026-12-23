import Link from 'next/link'
import { Badge, Card, NoAccess, PartnerShell, Stat, StatGrid, Table } from '@/components/partner/Shell'
import { partnerContext, withVenue } from '@/lib/partners/context'
import { fmtDate, loadVenueData } from '@/lib/partners/data'
import { formatUsd, SETTLEMENT_STATUS_LABEL } from '@/lib/partners/revenue'

export const dynamic = 'force-dynamic'

const TONE = { pending: 'warn', under_review: 'warn', approved: 'neutral', partially_paid: 'warn', paid: 'good', disputed: 'bad' } as const

export default async function PartnerSettlements({ searchParams }: { searchParams: Promise<{ venue?: string }> }) {
  const sp = await searchParams
  const ctx = await partnerContext(sp.venue, '/partner/settlements')
  if ('denied' in ctx) return <NoAccess />
  const multi = ctx.venues.length > 1
  const { events, settlements } = await loadVenueData(ctx.venue.venueId, ctx.venue.capacity)
  const byId = new Map(events.map((e) => [e.id, e]))
  const open = settlements.filter((s) => s.status !== 'paid')

  return (
    <PartnerShell ctx={ctx} active="/partner/settlements" title="Settlements" actions={<a href={`/api/partner/export?report=settlements&venue=${ctx.venue.venueId}`} className="rounded-lg border border-zinc-700 px-3 py-2 font-body text-xs">Download CSV</a>}>
      <StatGrid>
        <Stat label="Open settlements" value={open.length} tone={open.length ? 'warn' : undefined} />
        <Stat label="Paid" value={settlements.length - open.length} tone="good" />
        <Stat label="Outstanding" value={formatUsd(open.reduce((a, s) => a + s.totalCents - s.paidCents, 0))} />
      </StatGrid>
      <div className="mt-6">
        <Card>
          <Table
            head={['Event', 'Date', 'Applicable revenue', 'Venue share', 'Organizer share', 'Bar comm.', 'Adjustments', 'Settlement', 'Pays', 'Receives', 'Status', 'Paid on', 'Reference', '']}
            empty="No settlements yet. LoveNRnB creates one after each event is reconciled."
            rows={settlements.map((s) => {
              const e = byId.get(s.eventId)
              const r = s.snapshot.result
              return [
                e?.name ?? 'Event',
                e ? fmtDate(e.startsAt, e.timeZone) : '—',
                formatUsd(r?.totalDistributableCents ?? 0),
                formatUsd(r?.venueTicketShareCents ?? 0),
                formatUsd(r?.organizerTicketShareCents ?? 0),
                formatUsd(r?.barCommissionCents ?? 0),
                formatUsd(r?.adjustmentCents ?? 0),
                <strong key="t">{formatUsd(s.totalCents)}</strong>,
                s.payingParty,
                s.receivingParty,
                <Badge key="st" tone={TONE[s.status]}>{SETTLEMENT_STATUS_LABEL[s.status]}</Badge>,
                s.settlementDate ? fmtDate(s.settlementDate, ctx.venue.timeZone) : '—',
                s.paymentReference ?? '—',
                <Link key="v" href={withVenue(`/partner/settlements/${s.id}`, ctx.venue.venueId, multi)} className="underline">Statement</Link>,
              ]
            })}
          />
        </Card>
      </div>
    </PartnerShell>
  )
}
