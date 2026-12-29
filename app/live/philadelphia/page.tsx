import type { Metadata } from 'next'
import Image from 'next/image'
import { Navigation } from '@/components/Navigation'
import { Footer } from '@/components/Footer'
import { AnimatedSection } from '@/components/ui/AnimatedSection'
import { CityDates } from '@/components/sections/CityDates'

export const metadata: Metadata = {
  title: { absolute: 'LoveNRnB Live: Drake vs. Kanye West — Philadelphia, PA · Apr 15, 2027' },
  description:
    'Two iconic catalogs. One unforgettable night. Experience a DJ-led celebration of Drake and Kanye West, featuring their biggest hits, timeless classics and fan favorites. Thursday, April 15, 2027 at NOTO Philadelphia.',
  openGraph: {
    type: 'website',
    siteName: 'LoveNRnB',
    url: './',
    title: 'LoveNRnB Live: Drake vs. Kanye West — Philadelphia, PA',
    description: 'Two iconic catalogs. One unforgettable night. April 15, 2027 · NOTO Philadelphia.',
    images: [{ url: '/images/hero-concert.jpg', width: 2000, height: 1333, alt: 'LoveNRnB Live — Philadelphia 2027' }],
  },
  twitter: {
    card: 'summary_large_image',
    title: 'LoveNRnB Live · Drake vs. Kanye West · Philadelphia, PA · Apr 15, 2027',
    description: 'Two iconic catalogs. One unforgettable night. NOTO Philadelphia · April 15, 2027.',
    images: ['/images/hero-concert.jpg'],
  },
}

// New Philadelphia events show up here within a minute of publishing.
export const revalidate = 60

export default function PhiladelphiaPage() {
  return (
    <>
      <Navigation />
      <main className="bg-black min-h-screen">

        {/* ── Hero ── */}
        <section className="relative min-h-[70vh] flex flex-col justify-center overflow-hidden">
          <div className="absolute inset-0">
            <Image
              src="/images/hero-concert.jpg"
              alt="LoveNRnB Live — Philadelphia"
              fill
              className="object-cover object-center opacity-40"
              priority
            />
            <div
              className="absolute inset-0"
              style={{
                background: `
                  radial-gradient(ellipse 90% 70% at 50% 40%, rgba(204,0,0,0.18) 0%, rgba(140,0,0,0.06) 55%, transparent 75%),
                  linear-gradient(to bottom, rgba(0,0,0,0.6) 0%, rgba(0,0,0,0.4) 50%, #000 100%)
                `,
              }}
            />
          </div>
          <div className="absolute inset-x-0 bottom-0 h-48 pointer-events-none z-10" style={{ background: 'linear-gradient(to top, #000 0%, transparent 100%)' }} />

          <div className="relative z-20 container mx-auto px-6 pt-32 pb-24">
            <AnimatedSection className="max-w-4xl">
              <div className="inline-flex items-center gap-2 border border-gold/40 px-4 py-2 mb-10">
                <span className="w-1.5 h-1.5 rounded-full bg-gold animate-pulse flex-shrink-0" />
                <span className="font-body text-2xs text-gold uppercase tracking-[0.25em]">LoveNRnB Live · Philadelphia, PA · 2027</span>
              </div>
              <p className="font-body text-2xs text-gold uppercase tracking-[0.3em] mb-5">LoveNRnB Live Presents</p>
              <h1
                className="font-display font-black uppercase text-white leading-none mb-6"
                style={{ fontSize: 'clamp(3rem, 9vw, 9rem)', letterSpacing: '-0.03em' }}
              >
                Drake vs.<br /><span className="text-gold">Kanye West.</span>
              </h1>
              <p className="font-body text-base lg:text-xl text-white/60 max-w-xl leading-relaxed">
                Two iconic catalogs. One unforgettable night. Thursday, April 15, 2027 at NOTO Philadelphia.
              </p>
            </AnimatedSection>
          </div>
        </section>

        {/* Every Philadelphia date, live from the event catalog and always in date order. */}
        <CityDates city="Philadelphia" />

        <div className="w-full h-px bg-white/10" />

        {/* ── Event Details ── */}
        <section className="bg-black">
          <div
            className="py-20 lg:py-24"
            style={{ background: 'radial-gradient(ellipse 80% 60% at 20% 50%, rgba(204,0,0,0.14) 0%, transparent 70%), #000' }}
          >
            <div className="container mx-auto px-6">
              <AnimatedSection className="max-w-5xl">
                <div className="inline-flex items-center gap-2 border border-gold/40 px-4 py-2 mb-8">
                  <span className="w-1.5 h-1.5 rounded-full bg-gold animate-pulse flex-shrink-0" />
                  <span className="font-body text-2xs text-gold uppercase tracking-[0.25em]">Thursday · April 15, 2027</span>
                </div>

                <div className="grid grid-cols-1 lg:grid-cols-2 gap-12 items-start">
                  <div>
                    <p className="font-body text-2xs text-gold uppercase tracking-[0.3em] mb-4">NOTO Philadelphia · Philadelphia, PA</p>
                    <h2
                      className="font-display font-black uppercase text-white leading-none mb-5"
                      style={{ fontSize: 'clamp(2.5rem, 6vw, 6rem)', letterSpacing: '-0.03em' }}
                    >
                      Drake vs.<br /><span className="text-gold">Kanye West.</span>
                    </h2>
                    <p className="font-body text-base text-white/55 leading-relaxed mb-2">
                      Two iconic catalogs. One unforgettable night.
                    </p>
                    <p className="font-body text-base text-white/50 leading-relaxed mb-8">
                      Experience a DJ-led celebration of Drake and Kanye West, featuring their biggest hits,
                      timeless classics and fan favorites — all night long.
                    </p>
                    <a
                      href="https://laylo.com/lovenrnb_/m/SqriFk"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center justify-center h-12 px-10 font-body text-sm font-bold uppercase tracking-[0.2em] text-white bg-gold hover:bg-gold-light transition-colors duration-200"
                    >
                      Get Early Access
                    </a>
                    <p className="font-body text-2xs text-white/20 mt-4">Drake and Kanye West will not be performing at this event.</p>
                  </div>

                  <div className="space-y-0 border-t border-white/10 self-center">
                    {[
                      { label: 'Date', value: 'April 15, 2027' },
                      { label: 'Day', value: 'Thursday' },
                      { label: 'Venue', value: 'NOTO Philadelphia' },
                      { label: 'City', value: 'Philadelphia, PA' },
                    ].map(({ label, value }) => (
                      <div key={label} className="py-5 border-b border-white/10 flex justify-between items-center">
                        <p className="font-body text-2xs text-white/30 uppercase tracking-[0.2em]">{label}</p>
                        <p className="font-display font-black uppercase text-white text-base lg:text-lg">{value}</p>
                      </div>
                    ))}
                  </div>
                </div>
              </AnimatedSection>
            </div>
          </div>
        </section>

        <div className="w-full h-px bg-white/10" />

        {/* ── CTA ── */}
        <section className="bg-black py-20 lg:py-24">
          <div className="container mx-auto px-6">
            <AnimatedSection className="max-w-xl mx-auto text-center">
              <p className="font-body text-2xs text-gold uppercase tracking-[0.3em] mb-6">Philadelphia, PA · April 15, 2027</p>
              <h3
                className="font-display font-black uppercase text-white leading-none mb-6"
                style={{ fontSize: 'clamp(2.5rem, 6vw, 5rem)', letterSpacing: '-0.03em' }}
              >
                Get On<br /><span className="text-gold">The List.</span>
              </h3>
              <p className="font-body text-base text-white/45 leading-relaxed mb-10">
                Be first to know when tickets drop for Drake vs. Kanye West in Philadelphia.
              </p>
              <a
                href="https://laylo.com/lovenrnb_/m/SqriFk"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center justify-center h-14 px-14 font-body text-sm font-bold uppercase tracking-[0.2em] text-white bg-gold hover:bg-gold-light transition-colors duration-200"
              >
                Get Early Access
              </a>
            </AnimatedSection>
          </div>
        </section>

      </main>
      <Footer />
    </>
  )
}
