import type { Metadata } from 'next'
import { AnimatedSection } from '@/components/ui/AnimatedSection'
import { loadWebBrandDoc } from '@/lib/brand-doc'

export const revalidate = 60

export const metadata: Metadata = {
  title: 'OffTheWall Recap — Nightlife Moments',
  description: 'Photos and videos from OffTheWall events, nightlife experiences, and collaborations.',
}

const EVENTS = [
  {
    id: 'drake-vs-kanye',
    title: 'Drake vs. Kanye',
    subtitle: 'The Battle Night',
    photos: [
      '/images/offthewall/drake-vs-kanye/img-01.jpg',
      '/images/offthewall/drake-vs-kanye/img-02.jpg',
      '/images/offthewall/drake-vs-kanye/img-03.jpg',
      '/images/offthewall/drake-vs-kanye/img-04.jpg',
      '/images/offthewall/drake-vs-kanye/img-05.jpg',
      '/images/offthewall/drake-vs-kanye/img-06.jpg',
      '/images/offthewall/drake-vs-kanye/img-07.jpg',
    ],
  },
  {
    id: 'past-events',
    title: 'Past Events',
    subtitle: 'OffTheWall',
    photos: [
      '/images/offthewall/past-events/img-01.jpg',
      '/images/offthewall/past-events/img-02.jpg',
      '/images/offthewall/past-events/img-03.jpg',
      '/images/offthewall/past-events/img-04.jpg',
      '/images/offthewall/past-events/img-05.jpg',
      '/images/offthewall/past-events/img-06.jpg',
      '/images/offthewall/past-events/img-07.jpg',
      '/images/offthewall/past-events/img-08.jpg',
      '/images/offthewall/past-events/img-09.jpg',
    ],
  },
]

export default async function OffTheWallRecapPage() {
  // Photo groups come from the admin-editable OffTheWall content (blocks whose id starts with "recap-").
  const doc = await loadWebBrandDoc('offthewall')
  const groups = doc.blocks.filter((b) => b.id.startsWith('recap-') && b.images?.length)
  const events = groups.length > 0
    ? groups.map((b) => ({ id: b.id, title: b.title ?? 'Recap', subtitle: b.kicker ?? '', photos: (b.images ?? []).map((i) => i.src) }))
    : EVENTS
  return (
    <main className="bg-black min-h-screen pt-28">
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
              The Culture<br />
              <span className="text-otw">In Motion.</span>
            </h1>
            <p className="font-body text-base lg:text-lg text-white/50 max-w-xl leading-relaxed">
              Moments from OffTheWall events, nightlife experiences, and collaborations.
            </p>
          </AnimatedSection>
          <div className="w-full h-px bg-white/10" />
        </section>

        {/* Recap */}
        <section className="bg-black">
          <div className="container mx-auto px-6 py-16 lg:py-24 max-w-6xl">
            {events.map((event) => (
              <AnimatedSection key={event.id} className="mb-20">
                {/* Event label */}
                <div className="flex items-baseline gap-4 mb-8">
                  <h2
                    className="font-display font-black uppercase text-white leading-none"
                    style={{ fontSize: 'clamp(1.8rem, 5vw, 3.5rem)', letterSpacing: '-0.03em' }}
                  >
                    {event.title}
                  </h2>
                  <span className="font-body text-xs text-otw uppercase tracking-[0.2em] hidden sm:block">
                    {event.subtitle}
                  </span>
                </div>

                {/* Photo grid */}
                <div className="grid grid-cols-2 lg:grid-cols-3 gap-1">
                  {event.photos.map((src, i) => (
                    <div key={i} className="relative overflow-hidden group bg-zinc-900">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={src}
                        alt={`${event.title} — photo ${i + 1}`}
                        className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-105"
                        style={{ display: 'block', aspectRatio: '3/4' }}
                      />
                    </div>
                  ))}
                </div>
              </AnimatedSection>
            ))}

            {/* Videos */}
            {[
              { id: 'zCZm9sRn7Fc', title: 'Sunday Fundsy' },
              { id: 'EXEIXcc9CYk', title: 'Juneteenth' },
            ].map(({ id, title }) => (
              <AnimatedSection key={id} className="mb-20">
                <div className="flex items-baseline gap-4 mb-8">
                  <h2
                    className="font-display font-black uppercase text-white leading-none"
                    style={{ fontSize: 'clamp(1.8rem, 5vw, 3.5rem)', letterSpacing: '-0.03em' }}
                  >
                    {title}
                  </h2>
                  <span className="font-body text-xs text-otw uppercase tracking-[0.2em] hidden sm:block">
                    OffTheWall
                  </span>
                </div>
                <div className="relative w-full overflow-hidden bg-zinc-900" style={{ aspectRatio: '16/9' }}>
                  <iframe
                    src={`https://www.youtube.com/embed/${id}`}
                    title={`OffTheWall ${title}`}
                    allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                    allowFullScreen
                    className="absolute inset-0 w-full h-full"
                    style={{ border: 0 }}
                  />
                </div>
              </AnimatedSection>
            ))}

            {/* More coming soon */}
            <AnimatedSection>
              <div className="text-center py-16 border border-white/10">
                <p
                  className="font-display font-black uppercase text-white/10 leading-none mb-6"
                  style={{ fontSize: 'clamp(2.5rem, 7vw, 6rem)', letterSpacing: '-0.03em' }}
                >
                  More<br />Coming Soon.
                </p>
                <p className="font-body text-sm text-white/30 mb-8">
                  Event photos and videos will be added after each OffTheWall event.
                </p>
                <a
                  href="https://www.instagram.com/offthewallexperience/"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="font-body text-xs text-otw uppercase tracking-[0.15em] hover:text-otw-light transition-colors"
                >
                  Follow us on Instagram →
                </a>
              </div>
            </AnimatedSection>
          </div>
        </section>
    </main>
  )
}
