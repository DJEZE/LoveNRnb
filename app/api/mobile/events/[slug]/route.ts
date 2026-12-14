import { NextResponse } from 'next/server'
import { buildSections } from '@/lib/mobile-sheet'
import { getPublicEventBySlug } from '@/lib/tickets/catalog'
import { eventAboutText, eventHidesAddress, eventTagline, formatEventSchedule, publicAddress } from '@/lib/tickets/event-display'
import { eventHeroImages } from '@/lib/tickets/event-images'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export async function GET(_req: Request, { params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params
  const event = await getPublicEventBySlug(slug)
  if (!event) return NextResponse.json({ error: 'Event not found' }, { status: 404 })
  const { sections } = buildSections(event)
  return NextResponse.json({
    eventId: event.id,
    slug: event.slug,
    name: event.name,
    startsAt: event.startsAt,
    venue: event.venue,
    details: {
      tagline: eventTagline(event.description),
      description: event.description.trim(),
      about: eventAboutText(event.longDescription),
      agePolicy: event.agePolicy,
      doorsAt: event.doorsAt,
      doorsLabel: event.doorsAt !== event.startsAt ? event.doorsLabel : null,
      schedule: formatEventSchedule(event.startsAt, event.endsAt),
      address: publicAddress(event.venue, { hideAddress: eventHidesAddress(event) }),
      images: eventHeroImages(event.heroImageUrl, event.extraImages),
      lineup: event.lineup.map((p) => ({ id: p.id, name: p.name, role: p.role, photoUrl: p.photoUrl ?? null })),
      salesMode: event.salesMode,
    },
    sections,
  }, { headers: { 'Cache-Control': 'no-store' } })
}
