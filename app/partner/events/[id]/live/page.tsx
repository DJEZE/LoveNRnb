import { notFound } from 'next/navigation'
import { LiveMonitor } from '@/components/partner/LiveMonitor'
import { NoAccess, PartnerShell } from '@/components/partner/Shell'
import { partnerEvent } from '@/lib/partners/access'
import { partnerContext } from '@/lib/partners/context'
import { livePayload } from '@/lib/partners/live'
import { loadEventSummaries, loadVenueEvents } from '@/lib/partners/metrics'

export const dynamic = 'force-dynamic'

export default async function PartnerLive({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ venue?: string }> }) {
  const [{ id }, sp] = await Promise.all([params, searchParams])
  const ctx = await partnerContext(sp.venue, `/partner/events/${id}/live`)
  if ('denied' in ctx) return <NoAccess />
  const allowed = await partnerEvent(ctx.session, id)
  if (!allowed || allowed.venueId !== ctx.venue.venueId) notFound()
  const event = (await loadVenueEvents(ctx.venue.venueId)).find((e) => e.id === id)
  if (!event) notFound()
  const summary = (await loadEventSummaries([event], ctx.venue.capacity)).get(id)!
  return (
    <PartnerShell ctx={ctx} active="/partner/events" title={`Live · ${event.name}`}>
      <p className="mb-4 font-body text-sm text-zinc-400">
        {event.agePolicy || `${event.ageMinimum}+`}
        {ctx.venue.capacity ? ` · Venue capacity ${ctx.venue.capacity}` : ''}
      </p>
      <LiveMonitor eventId={id} initial={livePayload(summary)} />
    </PartnerShell>
  )
}
