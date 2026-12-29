import type { Metadata } from 'next'
import Image from 'next/image'
import { Navigation } from '@/components/Navigation'
import { Footer } from '@/components/Footer'
import { AnimatedSection } from '@/components/ui/AnimatedSection'
import { CityDates } from '@/components/sections/CityDates'
import { nightsHeadline } from '@/lib/calendar'
import { loadCityDates } from '@/lib/city-dates'

export const metadata: Metadata = {
  title: { absolute: 'LoveNRnB Live: Houston, TX — 2027' },
  description:
    'LoveNRnB Live in Houston, TX — 2027. See every upcoming date and get tickets.',
  openGraph: {
    type: 'website',
    siteName: 'LoveNRnB',
    url: './',
    title: 'LoveNRnB Live: Houston, TX — 2027',
    description: 'Every LoveNRnB Live date in Houston. See the dates and get tickets.',
    images: [{ url: '/images/hero-concert.jpg', width: 2000, height: 1333, alt: 'LoveNRnB Live — Houston 2027' }],
  },
  twitter: {
    card: 'summary_large_image',
    title: 'LoveNRnB Live · Houston, TX · 2027',
    description: 'Every LoveNRnB Live date in Houston',
    images: ['/images/hero-concert.jpg'],
  },
}

// New Houston events show up here within a minute of publishing.
export const revalidate = 60

export default async function HoustonPage() {
  const dates = await loadCityDates('Houston')
  const nights = nightsHeadline(dates.length)
  return (
    <>
      <Navigation />
      <main className="bg-black min-h-screen">

        {/* ── Hero ── */}
        <section className="relative min-h-[70vh] flex flex-col justify-center overflow-hidden">
          <div className="absolute inset-0">
            <Image
              src="/images/hero-concert.jpg"
              alt="LoveNRnB Live — Houston"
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
                <span className="font-body text-2xs text-gold uppercase tracking-[0.25em]">LoveNRnB Live · Houston, TX · 2027</span>
              </div>
              <p className="font-body text-2xs text-gold uppercase tracking-[0.3em] mb-5">LoveNRnB Live Presents</p>
              <h1
                className="font-display font-black uppercase text-white leading-none mb-6"
                style={{ fontSize: 'clamp(3rem, 9vw, 9rem)', letterSpacing: '-0.03em' }}
              >
                Houston.<br /><span className="text-gold">{nights || 'Live 2027'}.</span>
              </h1>
              <p className="font-body text-base lg:text-xl text-white/60 max-w-xl leading-relaxed">
                LoveNRnB Live in Houston, 2027. Every date is listed below.
              </p>
            </AnimatedSection>
          </div>
        </section>

        {/* Every Houston date, live from the event catalog and always in date order. */}
        <CityDates city="Houston" />

        <div className="w-full h-px bg-white/10" />

        {/* ── Night 1: Valentine's Experience ── */}
        <section className="bg-black">
          <div
            className="py-20 lg:py-24"
            style={{ background: 'radial-gradient(ellipse 80% 60% at 20% 50%, rgba(204,0,0,0.18) 0%, transparent 70%), #000' }}
          >
            <div className="container mx-auto px-6">
              <AnimatedSection className="max-w-5xl">
                <div className="inline-flex items-center gap-2 border border-gold/40 px-4 py-2 mb-8">
                  <span className="w-1.5 h-1.5 rounded-full bg-gold animate-pulse flex-shrink-0" />
                  <span className="font-body text-2xs text-gold uppercase tracking-[0.25em]">Night 1 · Friday, Feb 12</span>
                </div>

                <div className="grid grid-cols-1 lg:grid-cols-2 gap-12 items-start">
                  <div>
                    <p className="font-body text-2xs text-gold uppercase tracking-[0.3em] mb-4">Houston, TX · Valentine&apos;s Weekend</p>
                    <h2
                      className="font-display font-black uppercase text-white leading-none mb-5"
                      style={{ fontSize: 'clamp(2.5rem, 6vw, 6rem)', letterSpacing: '-0.03em' }}
                    >
                      The Valentine&apos;s<br /><span className="text-gold">Experience.</span>
                    </h2>
                    <p className="font-body text-base text-white/55 leading-relaxed mb-2">
                      DJ sets curated in the spirit of KWN and Summer Walker.
                    </p>
                    <p className="font-body text-base text-white/50 leading-relaxed mb-3">
                      SZA, Kehlani, Bryson Tiller, PARTYNEXTDOOR and more. The perfect Valentine&apos;s Weekend experience in Houston.
                    </p>
                    <p className="font-body text-xs text-white/25 uppercase tracking-[0.15em] mb-8">VIP Seating Available · DJ-Led Experience · Special Guest To Be Announced</p>
                    <a
                      href="/e/lovenrnb-the-valentine-s-experience"
                      className="inline-flex items-center justify-center h-12 px-10 font-body text-sm font-bold uppercase tracking-[0.2em] text-white bg-gold hover:bg-gold-light transition-colors duration-200"
                    >
                      Get Tickets
                    </a>
                  </div>

                  <div className="space-y-0 border-t border-white/10 self-center">
                    {[
                      { label: 'Date', value: 'February 12, 2027' },
                      { label: 'Day', value: 'Friday' },
                      { label: 'City', value: 'Houston, TX' },
                      { label: 'Theme', value: "Valentine's Weekend" },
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

        {/* ── Night 2: Road to LoveNRnB Fest ── */}
        <section className="bg-black">
          <div
            className="py-20 lg:py-24"
            style={{ background: 'radial-gradient(ellipse 80% 60% at 80% 50%, rgba(204,0,0,0.10) 0%, transparent 70%), #000' }}
          >
            <div className="container mx-auto px-6">
              <AnimatedSection delay={0.1} className="max-w-5xl">
                <div className="inline-flex items-center gap-2 border border-gold/40 px-4 py-2 mb-8">
                  <span className="w-1.5 h-1.5 rounded-full bg-gold animate-pulse flex-shrink-0" />
                  <span className="font-body text-2xs text-gold uppercase tracking-[0.25em]">Night 2 · Saturday, Apr 3</span>
                </div>

                <div className="grid grid-cols-1 lg:grid-cols-2 gap-12 items-start">
                  <div>
                    <p className="font-body text-2xs text-gold uppercase tracking-[0.3em] mb-4">NOTO Houston · Houston, TX</p>
                    <h2
                      className="font-display font-black uppercase text-white leading-none mb-5"
                      style={{ fontSize: 'clamp(2.5rem, 6vw, 6rem)', letterSpacing: '-0.03em' }}
                    >
                      Road to<br /><span className="text-gold">The Fest.</span>
                    </h2>
                    <p className="font-body text-base text-white/55 leading-relaxed mb-2">
                      The road to LoveNRnB Fest begins right here in Houston.
                    </p>
                    <p className="font-body text-base text-white/50 leading-relaxed mb-8">
                      2000s vs. 2010s — the hits that defined two generations on one dance floor.
                      Curated DJ sets, live entertainment and a special guest to be announced.
                    </p>
                    <a
                      href="https://laylo.com/lovenrnb_/m/sIogWr"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center justify-center h-12 px-10 font-body text-sm font-bold uppercase tracking-[0.2em] text-gold border border-gold/50 hover:border-gold hover:bg-gold/5 transition-all duration-200"
                    >
                      Get Early Access
                    </a>
                  </div>

                  <div className="space-y-0 border-t border-white/10 self-center">
                    {[
                      { label: 'Date', value: 'April 3, 2027' },
                      { label: 'Day', value: 'Saturday' },
                      { label: 'Venue', value: 'NOTO Houston' },
                      { label: 'City', value: 'Houston, TX' },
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
              <p className="font-body text-2xs text-gold uppercase tracking-[0.3em] mb-6">Houston, Texas · 2027</p>
              <h3
                className="font-display font-black uppercase text-white leading-none mb-6"
                style={{ fontSize: 'clamp(2.5rem, 6vw, 5rem)', letterSpacing: '-0.03em' }}
              >
                Get On<br /><span className="text-gold">The List.</span>
              </h3>
              <p className="font-body text-base text-white/45 leading-relaxed mb-10">
                The list hears first and gets first access to tickets for every date.
              </p>
              <a
                href="https://laylo.com/lovenrnb_/m/sIogWr"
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
