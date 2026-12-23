import { NextResponse, type NextRequest } from 'next/server'
import { chooseVenue, currentPartner, logPartnerAccess, PARTNER_NO_STORE } from '@/lib/partners/access'
import { attendanceCsv, eventDetailCsv, eventsCsv, revenueCsv, settlementsCsv } from '@/lib/partners/csv'
import { filterEvents, loadVenueData } from '@/lib/partners/data'
import { venueProfile } from '@/lib/partners/metrics'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export async function GET(req: NextRequest) {
  const session = await currentPartner()
  if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401, headers: PARTNER_NO_STORE })
  const q = req.nextUrl.searchParams
  // The venue in the URL is only a choice among the venues this login already has.
  const venueId = chooseVenue(session.venueIds, q.get('venue'))
  if (!venueId) return NextResponse.json({ error: 'Not found' }, { status: 404, headers: PARTNER_NO_STORE })
  const venue = await venueProfile(venueId)
  if (!venue) return NextResponse.json({ error: 'Not found' }, { status: 404, headers: PARTNER_NO_STORE })
  const report = q.get('report') ?? 'events'
  await logPartnerAccess(session, venueId, `export:${report}`)

  const { events, summaries, finance, settlements } = await loadVenueData(venueId, venue.capacity)
  const filtered = filterEvents(events, Object.fromEntries(['phase', 'series', 'q', 'from', 'to', 'month', 'year'].map((k) => [k, q.get(k) ?? undefined])))
  let body: string
  let name = report
  if (report === 'event') {
    const event = events.find((e) => e.id === q.get('event'))
    const x = event ? summaries.get(event.id) : undefined
    if (!event || !x) return NextResponse.json({ error: 'Not found' }, { status: 404, headers: PARTNER_NO_STORE })
    body = eventDetailCsv(event, x)
    name = `event-${event.slug}`
  } else if (report === 'attendance') body = attendanceCsv(filtered, summaries)
  else if (report === 'revenue') body = revenueCsv(filtered, summaries, finance)
  else if (report === 'settlements') body = settlementsCsv(settlements, events)
  else body = eventsCsv(filtered, summaries)

  const safeVenue = venue.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'venue'
  return new NextResponse(body, {
    headers: {
      ...PARTNER_NO_STORE,
      'Content-Type': 'text/csv; charset=utf-8',
      'Content-Disposition': `attachment; filename="${safeVenue}-${name}-${new Date().toISOString().slice(0, 10)}.csv"`,
    },
  })
}
