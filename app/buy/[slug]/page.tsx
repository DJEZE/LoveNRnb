import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import Link from 'next/link'
import { TicketDrawer } from '@/components/tickets/TicketDrawer'
import { SampleBanner } from '@/components/tickets/SampleBanner'
import { ConfigError } from '@/lib/tickets/config'
import { getPublicEventBySlug } from '@/lib/tickets/catalog'

export const dynamic = 'force-dynamic'

export async function generateMetadata({ params }: { params: { slug: string } }): Promise<Metadata> {
  try {
    const event = await getPublicEventBySlug(params.slug)
    if (!event) return { title: 'Tickets' }
    return {
      title: `${event.name} — Tickets`,
      description: event.description,
      openGraph: event.heroImageUrl ? { images: [event.heroImageUrl] } : undefined,
      robots: { index: false, follow: false },
    }
  } catch {
    return { title: 'Tickets', robots: { index: false, follow: false } }
  }
}

function formatDateRange(startsAt: string, endsAt: string | null, timezone: string): string {
  const start = new Date(startsAt)
  const dateStr = start.toLocaleDateString('en-US', {
    weekday: 'short', month: 'short', day: 'numeric', year: 'numeric', timeZone: timezone,
  })
  const startTime = start.toLocaleTimeString('en-US', {
    hour: 'numeric', minute: '2-digit', timeZone: timezone,
  })
  if (!endsAt) return `${dateStr} at ${startTime}`
  const endTime = new Date(endsAt).toLocaleTimeString('en-US', {
    hour: 'numeric', minute: '2-digit', timeZone: timezone,
  })
  return `${dateStr} at ${startTime} - ${endTime}`
}

export default async function BuyEventPage({
  params,
  searchParams,
}: {
  params: { slug: string }
  searchParams: { canceled?: string }
}) {
  try {
    const event = await getPublicEventBySlug(params.slug)
    if (!event) notFound()

    const { venue } = event
    const dateRange = formatDateRange(event.startsAt, event.endsAt, venue.timezone)
    const mapsUrl = `https://maps.google.com/?q=${encodeURIComponent(`${venue.address}, ${venue.city}, ${venue.state} ${venue.postalCode}`)}`

    const availableTiers = event.tiers.filter((t) => t.visibility === 'public' && t.onSale && t.selectable > 0)
    const minPriceCents = availableTiers.length > 0
      ? Math.min(...availableTiers.map((t) => t.priceCents))
      : event.tiers[0]?.priceCents ?? 0

    return (
      <main className="bg-black min-h-screen text-white">
        {event.isSample && <SampleBanner />}

        {/* Full-bleed hero */}
        <div className="relative">
          {event.heroImageUrl ? (
            <div className="relative" style={{ height: '62vmax', maxHeight: '72vh', minHeight: '300px' }}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={event.heroImageUrl}
                alt={event.name}
                className="w-full h-full object-cover object-top"
              />
              {/* Subtle bottom fade */}
              <div className="absolute inset-x-0 bottom-0 h-32 bg-gradient-to-t from-black to-transparent" />
            </div>
          ) : (
            <div className="h-56 bg-zinc-900" />
          )}

          {/* Floating back button */}
          <div className="absolute top-0 inset-x-0 pt-14 px-4 flex items-center justify-between pointer-events-none">
            <Link
              href="/"
              className="pointer-events-auto w-10 h-10 rounded-full bg-black/50 backdrop-blur-sm flex items-center justify-center hover:bg-black/70 transition-colors"
              aria-label="Back"
            >
              <svg className="w-5 h-5 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" />
              </svg>
            </Link>
          </div>
        </div>

        {/* Event info */}
        <div className="px-5 pt-6 pb-36">
          {searchParams.canceled === '1' && (
            <div className="bg-zinc-900 border border-zinc-800 rounded-2xl px-4 py-3 mb-5">
              <p className="text-zinc-400 text-sm">No charge was made. Held seats return to the pool in about 30 minutes.</p>
            </div>
          )}

          {/* Event name */}
          <h1 className="text-4xl font-bold text-white leading-tight mb-4">
            {event.name}
          </h1>

          {/* Date */}
          <p className="text-white text-sm mb-1">{dateRange}</p>

          {/* Venue */}
          <p className="text-zinc-500 text-sm mb-6">
            {venue.name}
            {venue.address && (
              <>
                {' • '}
                <a
                  href={mapsUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-zinc-400 hover:text-white transition-colors"
                >
                  View Location
                </a>
              </>
            )}
          </p>

          {/* Description */}
          {event.description && (
            <p className="text-zinc-400 text-sm leading-relaxed mb-6">{event.description}</p>
          )}

          {/* Details pills */}
          <div className="flex flex-wrap gap-2">
            <span className="bg-zinc-900 border border-zinc-800 text-zinc-400 text-xs px-3 py-1.5 rounded-full">
              {event.agePolicy}
            </span>
            {event.tiers[0] && (
              <span className="bg-zinc-900 border border-zinc-800 text-zinc-400 text-xs px-3 py-1.5 rounded-full">
                Doors {event.doorsLabel}
              </span>
            )}
          </div>
        </div>

        {/* Ticket drawer (sticky CTA + slide-up sheet) */}
        {event.salesMode === 'onsale' ? (
          <TicketDrawer
            tiers={event.tiers}
            minPriceCents={minPriceCents}
            eventName={event.name}
          />
        ) : (
          <div className="fixed bottom-0 inset-x-0 z-40 pb-6 pt-3 px-5 bg-gradient-to-t from-black via-black/95 to-transparent">
            <div className="w-full bg-zinc-800 text-zinc-400 font-semibold text-base py-4 rounded-full text-center">
              {event.salesMode === 'presale' ? 'Presale — not yet on sale' : 'Tickets not on sale yet'}
            </div>
          </div>
        )}
      </main>
    )
  } catch (error) {
    if (error instanceof ConfigError) {
      console.error('[buy/page] checkout not configured:', error.message)
      notFound()
    }
    throw error
  }
}
