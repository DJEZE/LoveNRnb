import type { Metadata } from 'next'
import Link from 'next/link'
import { Navigation } from '@/components/Navigation'
import { Footer } from '@/components/Footer'
import { SampleBanner } from '@/components/tickets/SampleBanner'
import { ConfigError } from '@/lib/tickets/config'
import { listPublicEvents } from '@/lib/tickets/catalog'
import { formatCents } from '@/lib/tickets/money'
import { tierFeeQuote } from '@/lib/tickets/offer'

export const revalidate = 30

export const metadata: Metadata = {
  title: 'Buy tickets',
  robots: { index: false, follow: false },
}

export default async function BuyIndexPage() {
  try {
    const events = await listPublicEvents()
    return (
      <>
        <Navigation />
        <main className="bg-black min-h-screen pt-20 text-white">
          <div className="container mx-auto px-6 py-12">
            <h1 className="font-display font-black uppercase text-5xl mb-8">Tickets</h1>
            {events.length === 0 ? (
              <p className="font-body text-white">No events are on sale.</p>
            ) : (
              <ul className="space-y-8">
                {events.map((event) => (
                  <li key={event.id} className="border border-white/15">
                    {event.isSample && <SampleBanner />}
                    <div className="p-6">
                      <h2 className="font-display uppercase text-3xl mb-2">
                        <Link href={`/e/${event.slug}`} className="focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-white">
                          {event.name}
                        </Link>
                      </h2>
                      <p className="font-body text-sm text-white/80 mb-2">
                        {event.venue.name} · {event.venue.city}, {event.venue.state}
                      </p>
                      <p className="font-body text-sm mb-4">Doors {event.doorsLabel}</p>
                      <ul className="font-body text-sm space-y-1">
                        {event.tiers.map((tier) => (
                          <li key={tier.id}>
                            {tier.name}: {formatCents(tierFeeQuote(tier).totalCents, tier.currency)} all-in
                            {tier.onSale ? ` · ${tier.remaining} left` : tier.reason ? ` · ${tier.reason}` : ''}
                          </li>
                        ))}
                      </ul>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </main>
        <Footer />
      </>
    )
  } catch (error) {
    if (error instanceof ConfigError) {
      return <ConfigNotice message={error.message} />
    }
    throw error
  }
}

function ConfigNotice({ message }: { message: string }) {
  return (
    <main className="bg-black min-h-screen text-white p-8">
      <h1 className="font-display text-3xl mb-4">Ticket checkout is not configured</h1>
      <p className="font-body">{message}</p>
    </main>
  )
}
