import { notFound } from 'next/navigation'
import { PrintButton } from '@/components/partner/PrintButton'
import { NoAccess } from '@/components/partner/Shell'
import { partnerContext } from '@/lib/partners/context'
import { fmtDate } from '@/lib/partners/data'
import { loadVenueEvents } from '@/lib/partners/metrics'
import { formatUsd, SETTLEMENT_STATUS_LABEL } from '@/lib/partners/revenue'
import { loadSettlements } from '@/lib/partners/store'

export const dynamic = 'force-dynamic'

export default async function SettlementStatement({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ venue?: string }> }) {
  const [{ id }, sp] = await Promise.all([params, searchParams])
  const ctx = await partnerContext(sp.venue, `/partner/settlements/${id}`)
  if ('denied' in ctx) return <NoAccess />
  // Loaded through the venue filter: another venue's settlement id finds nothing.
  const s = (await loadSettlements([ctx.venue.venueId])).find((x) => x.id === id)
  if (!s) notFound()
  const event = (await loadVenueEvents(ctx.venue.venueId)).find((e) => e.id === s.eventId)
  const r = s.snapshot.result
  const lines: [string, number][] = r ? [
    ['Online ticket revenue (distributable)', r.onlineDistributableCents],
    ['Door revenue (distributable)', r.doorDistributableCents],
    ['Total applicable revenue', r.totalDistributableCents],
    ['Venue ticket share', r.venueTicketShareCents],
    ['Organizer ticket share', r.organizerTicketShareCents],
    ['Guarantee top-up', r.guaranteeTopUpCents],
    ['Rental fee', r.rentalFeeCents],
    ['Bar commission (venue → organizer)', -r.barCommissionCents],
    ['Venue-covered expenses (venue → organizer)', -r.venueReimbursesCents],
    ['Approved adjustments', r.adjustmentCents],
  ] : []

  return (
    <div className="mx-auto max-w-3xl px-6 py-10 print:bg-white print:text-black">
      <div className="mb-8 flex items-start justify-between gap-4">
        <div>
          <p className="font-body text-xs uppercase tracking-[0.2em] text-zinc-500">Settlement statement</p>
          <h1 className="font-display text-3xl font-black uppercase">{ctx.venue.name}</h1>
          <p className="font-body text-sm text-zinc-400 print:text-zinc-700">{event?.name ?? 'Event'} · {event ? fmtDate(event.startsAt, event.timeZone) : ''}</p>
        </div>
        <PrintButton />
      </div>
      <table className="w-full font-body text-sm">
        <tbody>
          {lines.map(([label, cents]) => (
            <tr key={label} className="border-b border-zinc-800 print:border-zinc-300">
              <td className="py-2">{label}</td>
              <td className="py-2 text-right tabular-nums">{formatUsd(cents)}</td>
            </tr>
          ))}
          <tr>
            <td className="py-3 font-semibold">Settlement amount</td>
            <td className="py-3 text-right text-lg font-black tabular-nums">{formatUsd(s.totalCents)}</td>
          </tr>
        </tbody>
      </table>
      <dl className="mt-6 grid grid-cols-2 gap-3 font-body text-sm">
        <dt className="text-zinc-500">Paying party</dt><dd>{s.payingParty}</dd>
        <dt className="text-zinc-500">Receiving party</dt><dd>{s.receivingParty}</dd>
        <dt className="text-zinc-500">Status</dt><dd>{SETTLEMENT_STATUS_LABEL[s.status]}</dd>
        <dt className="text-zinc-500">Paid so far</dt><dd>{formatUsd(s.paidCents)}</dd>
        <dt className="text-zinc-500">Settlement date</dt><dd>{s.settlementDate ? fmtDate(s.settlementDate, ctx.venue.timeZone) : '—'}</dd>
        <dt className="text-zinc-500">Payment reference</dt><dd>{s.paymentReference ?? '—'}</dd>
        <dt className="text-zinc-500">Agreement</dt><dd>{s.snapshot.agreementName ? `${s.snapshot.agreementName} v${s.snapshot.agreementVersion}` : '—'}</dd>
      </dl>
      <p className="mt-8 font-body text-xs text-zinc-500">Calculated with the agreement terms in force when this settlement was created. Later agreement changes do not alter it.</p>
    </div>
  )
}
