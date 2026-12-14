import { NextResponse } from 'next/server'
import { buildSections } from '@/lib/mobile-sheet'
import { getPublicEventBySlug } from '@/lib/tickets/catalog'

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
    sections,
  }, { headers: { 'Cache-Control': 'no-store' } })
}
