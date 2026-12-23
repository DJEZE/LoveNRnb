import { NextResponse, type NextRequest } from 'next/server'
import { currentPartner, PARTNER_NO_STORE, partnerEvent } from '@/lib/partners/access'
import { livePayload } from '@/lib/partners/live'
import { loadEventSummaries, loadVenueEvents, venueProfile } from '@/lib/partners/metrics'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export async function GET(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const session = await currentPartner()
  if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401, headers: PARTNER_NO_STORE })
  const { id } = await params
  const allowed = await partnerEvent(session, id)
  if (!allowed) return NextResponse.json({ error: 'Not found' }, { status: 404, headers: PARTNER_NO_STORE })
  const venue = await venueProfile(allowed.venueId)
  const event = (await loadVenueEvents(allowed.venueId)).find((e) => e.id === id)
  if (!venue || !event) return NextResponse.json({ error: 'Not found' }, { status: 404, headers: PARTNER_NO_STORE })
  const summary = (await loadEventSummaries([event], venue.capacity)).get(id)!
  return NextResponse.json(livePayload(summary), { headers: PARTNER_NO_STORE })
}
