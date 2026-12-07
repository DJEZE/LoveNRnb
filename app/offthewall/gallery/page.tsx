import type { Metadata } from 'next'
import Image from 'next/image'
import { Navigation } from '@/components/Navigation'
import { Footer } from '@/components/Footer'
import { AnimatedSection } from '@/components/ui/AnimatedSection'

export const metadata: Metadata = {
  title: 'OffTheWall Gallery — Nightlife Moments',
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
]

export default function OffTheWallGalleryPage() {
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
              The Culture<br />
              <span className="text-otw">In Motion.</span>
            </h1>
            <p className="font-body text-base lg:text-lg text-white/50 max-w-xl leading-relaxed">
              Moments from OffTheWall events, nightlife experiences, and collaborations.
            </p>
          </AnimatedSection>
          <div className="w-full h-px bg-white/10" />
        </section>

        {/* Gallery */}
        <section className="bg-black">
          <div className="container mx-auto px-6 py-16 lg:py-24 max-w-6xl">
            {EVENTS.map((event) => (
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

                {/* Masonry-style grid */}
                <div className="columns-2 lg:columns-3 gap-1 space-y-1">
                  {event.photos.map((src, i) => (
                    <div
                      key={i}
                      className="relative overflow-hidden break-inside-avoid group"
                      style={{ marginBottom: '4px' }}
                    >
                      <Image
                        src={src}
                        alt={`${event.title} — photo ${i + 1}`}
                        width={800}
                        height={1000}
                        className="w-full h-auto object-cover transition-transform duration-500 group-hover:scale-105"
                        sizes="(max-width: 768px) 50vw, 33vw"
                      />
                      {/* Hover overlay */}
                      <div className="absolute inset-0 bg-gradient-to-t from-black/60 via-transparent to-transparent opacity-0 group-hover:opacity-100 transition-opacity duration-300" />
                    </div>
                  ))}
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
                  href="https://www.instagram.com/lovenrnbfest"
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
      <Footer />
    </>
  )
}
