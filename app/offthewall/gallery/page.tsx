import type { Metadata } from 'next'
import { Navigation } from '@/components/Navigation'
import { Footer } from '@/components/Footer'
import { AnimatedSection } from '@/components/ui/AnimatedSection'

export const metadata: Metadata = {
  title: 'OffTheWall Gallery — Nightlife Moments',
  description: 'Photos and videos from OffTheWall events, nightlife experiences, and collaborations.',
}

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
          <div className="container mx-auto px-6 py-16 lg:py-24">
            <AnimatedSection className="max-w-5xl mx-auto">
              <div className="grid grid-cols-2 lg:grid-cols-3 gap-1 mb-16">
                {Array.from({ length: 9 }).map((_, i) => (
                  <div
                    key={i}
                    className="relative aspect-square overflow-hidden flex items-center justify-center"
                    style={{
                      background: `radial-gradient(ellipse at ${i % 3 === 0 ? '30%' : i % 3 === 1 ? '50%' : '70%'} 50%, rgba(217,70,239,0.1) 0%, #0a0a0a 70%)`,
                    }}
                  >
                    <span
                      className="font-display font-black uppercase text-white/5 select-none"
                      style={{ fontSize: 'clamp(3rem, 8vw, 6rem)', letterSpacing: '-0.04em' }}
                    >
                      OTW
                    </span>
                  </div>
                ))}
              </div>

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
