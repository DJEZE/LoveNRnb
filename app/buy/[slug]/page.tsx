import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { Navigation } from '@/components/Navigation'
import { Footer } from '@/components/Footer'
import { BuyForm } from '@/components/tickets/BuyForm'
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

    const dateLabel = new Date(event.startsAt).toLocaleDateString('en-US', {
      weekday: 'long',
      month: 'long',
      day: 'numeric',
      year: 'numeric',
    })
    const venue = event.venue

    return (
      <>
        <Navigation />
        <main className="bg-black min-h-screen pt-16 text-white">
          {event.isSample && <SampleBanner />}

          {/* Hero */}
          <div className="relative">
            {event.heroImageUrl ? (
              <div className="relative h-72 md:h-96 overflow-hidden">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={event.heroImageUrl}
                  alt=""
                  className="w-full h-full object-cover object-center"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-black via-black/50 to-transparent" />
              </div>
            ) : (
              <div className="h-24 bg-zinc-950" />
            )}

            {/* Event identity — overlaid on hero */}
            <div className="container mx-auto px-6 max-w-5xl">
              <div className={event.heroImageUrl ? '-mt-24 relative z-10 pb-6' : 'pt-8 pb-6'}>
                <p className="font-body text-xs uppercase tracking-[0.25em] text-white/60 mb-2">LoveNRnB</p>
                <h1 className="font-display font-black uppercase text-4xl md:text-6xl leading-none mb-3">
                  {event.name}
                </h1>
                <div className="flex flex-wrap gap-x-6 gap-y-1 text-sm text-white/70 font-body">
                  <span>{dateLabel}</span>
                  <span>{venue.name}</span>
                  <span>{venue.city}, {venue.state}</span>
                </div>
              </div>
            </div>
          </div>

          {/* Body */}
          <div className="container mx-auto px-6 max-w-5xl pb-20">
            {searchParams.canceled === '1' && (
              <p role="status" className="font-body text-sm border border-white/20 p-4 mb-8 text-white/70">
                No charge was made. Held seats return to the pool in about 30 minutes.
              </p>
            )}

            <div className="grid md:grid-cols-[1fr_380px] gap-10">
              {/* Left column — description */}
              <div>
                {event.description && (
                  <p className="font-body text-white/80 leading-relaxed mb-6">{event.description}</p>
                )}
                <div className="space-y-1 text-sm font-body text-white/60">
                  <p>Doors {event.doorsLabel}</p>
                  <p>Show {event.showLabel}</p>
                  <p>Age policy: {event.agePolicy}</p>
                  <p>{venue.address}, {venue.city}, {venue.state} {venue.postalCode}</p>
                </div>
              </div>

              {/* Right column — ticket form */}
              <div>
                <p className="font-body text-xs uppercase tracking-[0.2em] text-white/50 mb-4">Tickets</p>
                {event.salesMode === 'onsale' ? (
                  <BuyForm tiers={event.tiers} />
                ) : (
                  <div className="border border-white/10 p-6">
                    <p className="font-body text-white/60 text-sm">
                      {event.salesMode === 'presale' ? 'Presale is active.' : 'Tickets are not on sale yet.'}
                    </p>
                  </div>
                )}
              </div>
            </div>
          </div>
        </main>
        <Footer />
      </>
    )
  } catch (error) {
    if (error instanceof ConfigError) {
      console.error('[buy/page] checkout not configured:', error.message)
      notFound()
    }
    throw error
  }
}
