import type { Metadata } from 'next'
import { Navigation } from '@/components/Navigation'
import { Footer } from '@/components/Footer'
import { AnimatedSection } from '@/components/ui/AnimatedSection'
import { listPublicEvents } from '@/lib/tickets/catalog'

export const dynamic = 'force-dynamic'

export const metadata: Metadata = {
  title: 'OffTheWall Events — Multi-Genre Nightlife Experiences',
  description: 'Upcoming OffTheWall events, collaborative experiences with LoveNRnB, and official concert afterparties.',
}

export const revalidate = 60

export default async function OffTheWallEventsPage() {
  const allEvents = await listPublicEvents()
  const events = allEvents.filter((e) => e.brand === 'offthewall' || e.brand === 'collab')

  return (
    <>
      <Navigation />
      <main className="bg-black min-h-screen pt-20">
        {/* Header */}
        <section
          className="relative overflow-hidden"
          style={{
            background: `radial-gradient(ellipse 80% 60% at 50% 50%, rgba(217,70,239,0.15) 0%, rgba(162,28,175,0.06) 45%, transparent 70%), #000`,
          }}
        >
          <AnimatedSection className="container mx-auto px-6 py-20 lg:py-28">
            <p className="font-body text-2xs text-otw uppercase tracking-[0.3em] mb-6">
              OffTheWall
            </p>
            <h1
              className="font-display font-black uppercase text-white leading-none mb-6"
              style={{ fontSize: 'clamp(3.5rem, 10vw, 9rem)', letterSpacing: '-0.03em' }}
            >
              Upcoming<br />
              <span className="text-otw">Events.</span>
            </h1>
            <p className="font-body text-base lg:text-lg text-white/50 max-w-xl leading-relaxed">
              Standalone nightlife experiences, collaborative events, and official afterparties.
            </p>
          </AnimatedSection>
          <div className="w-full h-px bg-white/10" />
        </section>

        {/* Events */}
        <section className="bg-black">
          <div className="container mx-auto px-6 py-16 lg:py-20">
            <div className="max-w-3xl mx-auto">
              {events.length === 0 ? (
                <AnimatedSection className="py-20 text-center">
                  <p
                    className="font-display font-black uppercase text-white/10 leading-none mb-6"
                    style={{ fontSize: 'clamp(3rem, 8vw, 7rem)', letterSpacing: '-0.03em' }}
                  >
                    Coming<br />Soon.
                  </p>
                  <p className="font-body text-base text-white/40 mb-10">
                    OffTheWall events are on the way. Join the community to get first access.
                  </p>
                  <a
                    href="https://laylo.com/lovenrnb_/X16P9f"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center justify-center h-12 px-10 font-body text-sm font-bold uppercase tracking-[0.2em] text-white bg-otw hover:bg-otw-light transition-colors duration-200"
                  >
                    Join the Community
                  </a>
                </AnimatedSection>
              ) : (
                <div className="space-y-6">
                  {events.map((event) => (
                    <AnimatedSection key={event.id}>
                      <div
                        className="relative overflow-hidden border border-otw/30 p-8 lg:p-10"
                        style={{
                          background: 'radial-gradient(ellipse 100% 70% at 20% 50%, rgba(217,70,239,0.12) 0%, rgba(162,28,175,0.04) 55%, transparent 80%), #0a0a0a',
                        }}
                      >
                        <div className="relative z-10">
                          {event.brand === 'collab' && (
                            <div className="inline-flex items-center gap-2 border border-otw/40 px-3 py-1.5 mb-6">
                              <span className="w-1.5 h-1.5 rounded-full bg-otw animate-pulse flex-shrink-0" />
                              <span className="font-body text-2xs text-otw uppercase tracking-[0.2em]">OffTheWall × LoveNRnB</span>
                            </div>
                          )}
                          {event.brand === 'offthewall' && (
                            <div className="inline-flex items-center gap-2 border border-otw/40 px-3 py-1.5 mb-6">
                              <span className="w-1.5 h-1.5 rounded-full bg-otw animate-pulse flex-shrink-0" />
                              <span className="font-body text-2xs text-otw uppercase tracking-[0.2em]">OffTheWall</span>
                            </div>
                          )}
                          <p className="font-body text-2xs text-white/40 uppercase tracking-[0.2em] mb-3">
                            {event.venue.city}, {event.venue.state}
                          </p>
                          <h2
                            className="font-display font-black uppercase text-white leading-none mb-4"
                            style={{ fontSize: 'clamp(2rem, 5vw, 4rem)', letterSpacing: '-0.03em' }}
                          >
                            {event.name}
                          </h2>
                          <p className="font-body text-sm text-white/50 leading-relaxed mb-6 max-w-lg">
                            {event.description}
                          </p>
                          <a
                            href={`/e/${event.slug}`}
                            className="inline-flex items-center justify-center h-11 px-8 font-body text-sm font-bold uppercase tracking-[0.2em] text-white bg-otw hover:bg-otw-light transition-colors duration-200"
                          >
                            Get Tickets
                          </a>
                        </div>
                      </div>
                    </AnimatedSection>
                  ))}
                </div>
              )}
            </div>
          </div>
        </section>
      </main>
      <Footer />
    </>
  )
}
