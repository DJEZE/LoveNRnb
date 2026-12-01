import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { Navigation } from '@/components/Navigation'
import { Footer } from '@/components/Footer'
import { BuyForm } from '@/components/tickets/BuyForm'
import { SampleBanner } from '@/components/tickets/SampleBanner'
import { ConfigError } from '@/lib/tickets/config'
import { getPublicEventBySlug } from '@/lib/tickets/catalog'

export const dynamic = 'force-dynamic'

export const metadata: Metadata = {
  title: 'Buy tickets',
  robots: { index: false, follow: false },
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
    const place = `${event.venue.address}, ${event.venue.city}, ${event.venue.state} ${event.venue.postalCode}`
    return (
      <>
        <Navigation />
        <main className="bg-black min-h-screen pt-20 text-white">
          <div className="container mx-auto px-6 py-12 max-w-3xl">
            {event.isSample && (
              <div className="mb-8">
                <SampleBanner />
              </div>
            )}
            {searchParams.canceled === '1' && (
              <p role="status" className="font-body text-sm border border-white/30 p-4 mb-8">
                No charge was made. Those seats stay held until Stripe expires the checkout, about 30 minutes, plus a short grace period. Then they go back on sale.
              </p>
            )}
            <p className="font-body text-xs uppercase tracking-[0.2em] text-white/70 mb-3">LoveNRnB</p>
            <h1 className="font-display font-black uppercase text-5xl mb-4">{event.name}</h1>
            <p className="font-body text-white mb-2">{event.venue.name}</p>
            <p className="font-body text-sm text-white/80 mb-2">{place}</p>
            <p className="font-body text-sm mb-2">Doors {event.doorsLabel}</p>
            <p className="font-body text-sm mb-6">Age: {event.agePolicy}</p>
            <p className="font-body text-sm text-white/90 mb-8 max-w-xl">{event.description}</p>
            {event.heroImageUrl && (
              // The image is a URL. The host is not known ahead of time, so this is not next/image.
              // eslint-disable-next-line @next/next/no-img-element
              <img src={event.heroImageUrl} alt="" className="mb-8 max-h-80 w-full object-cover" />
            )}
            {event.salesMode === 'onsale' ? (
              <BuyForm tiers={event.tiers} />
            ) : (
              <p className="font-body">Tickets are not on sale for this event.</p>
            )}
          </div>
        </main>
        <Footer />
      </>
    )
  } catch (error) {
    if (error instanceof ConfigError) {
      return (
        <main className="bg-black min-h-screen text-white p-8">
          <h1 className="font-display text-3xl mb-4">Ticket checkout is not configured</h1>
          <p className="font-body">{error.message}</p>
        </main>
      )
    }
    throw error
  }
}
