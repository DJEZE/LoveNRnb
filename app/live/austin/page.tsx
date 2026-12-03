import type { Metadata } from 'next'
import Image from 'next/image'
import { Navigation } from '@/components/Navigation'
import { Footer } from '@/components/Footer'
import { AnimatedSection } from '@/components/ui/AnimatedSection'

export const metadata: Metadata = {
  title: 'LoveNRnB Live: US vs. UK R&B — Austin, April 17, 2027',
  description:
    'LoveNRnB Live: US vs. UK R&B. April 17, 2027 at Riviere in Austin, TX. Two cultures. Two sounds. One unforgettable night. Special guest to be announced. Sign up for exclusive presale access.',
  openGraph: {
    title: 'LoveNRnB Live: US vs. UK R&B — Austin, April 17, 2027',
    description:
      'April 17, 2027 · Riviere · Austin, TX. Two cultures. Two sounds. One unforgettable night. Special guest to be announced.',
    images: [
      {
        url: '/images/hero-concert.jpg',
        width: 2000,
        height: 1333,
        alt: 'LoveNRnB Live: US vs. UK R&B — Austin 2027',
      },
    ],
  },
  twitter: {
    card: 'summary_large_image',
    title: 'LoveNRnB Live: US vs. UK R&B · Austin, April 17',
    description: 'Riviere · Austin, TX. Two cultures. Two sounds. Special guest to be announced.',
    images: ['/images/hero-concert.jpg'],
  },
}

export default function AustinPage() {
  return (
    <>
      <Navigation />
      <main className="bg-black min-h-screen">

        {/* ── Hero ── */}
        <section className="relative min-h-screen flex flex-col justify-center overflow-hidden">
          <div className="absolute inset-0">
            <Image
              src="/images/hero-concert.jpg"
              alt="LoveNRnB Live — Austin"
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

          <div
            className="absolute inset-x-0 bottom-0 h-48 pointer-events-none z-10"
            style={{ background: 'linear-gradient(to top, #000 0%, transparent 100%)' }}
          />

          <div className="relative z-20 container mx-auto px-6 pt-32 pb-24">
            <AnimatedSection className="max-w-5xl">

              <div className="inline-flex items-center gap-2 border border-gold/40 px-4 py-2 mb-10">
                <span className="w-1.5 h-1.5 rounded-full bg-gold animate-pulse flex-shrink-0" />
                <span className="font-body text-2xs text-gold uppercase tracking-[0.25em]">
                  LoveNRnB Live · Austin, TX · April 17, 2027
                </span>
              </div>

              <p className="font-body text-2xs text-gold uppercase tracking-[0.3em] mb-5">
                LoveNRnB Live Presents
              </p>

              <h1
                className="font-display font-black uppercase text-white leading-none mb-6"
                style={{ fontSize: 'clamp(3rem, 9vw, 9rem)', letterSpacing: '-0.03em' }}
              >
                US vs. UK<br />
                <span className="text-gold">R&amp;B.</span>
              </h1>

              <p className="font-body text-base lg:text-xl text-white/60 max-w-xl leading-relaxed mb-5 italic">
                Two cultures. Two sounds. One unforgettable night.
              </p>

              <p className="font-body text-base lg:text-lg text-white/50 max-w-2xl leading-relaxed mb-14">
                Experience the best of American and British R&amp;B through curated DJ sets,
                immersive production and incredible energy. At Riviere in Austin, Texas.
              </p>

              <div className="flex flex-col sm:flex-row gap-4">
                <a
                  href="https://laylo.com/lovenrnb_/X16P9f"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center justify-center h-14 px-10 font-body text-sm font-bold uppercase tracking-[0.2em] text-white bg-gold hover:bg-gold-light transition-colors duration-200"
                >
                  Get Early Access
                </a>
                <a
                  href="/live"
                  className="inline-flex items-center justify-center h-14 px-10 font-body text-sm font-bold uppercase tracking-[0.2em] text-gold border border-gold/50 hover:border-gold hover:bg-gold/5 transition-all duration-200"
                >
                  About LoveNRnB Live
                </a>
              </div>

            </AnimatedSection>
          </div>
        </section>

        {/* ── Event Details ── */}
        <section className="bg-black">
          <div className="w-full h-px bg-white/10" />
          <div className="container mx-auto px-6 py-16 lg:py-20">
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-px bg-white/10">
              {[
                { label: 'Date', value: 'April 17, 2027' },
                { label: 'Day', value: 'Friday' },
                { label: 'Venue', value: 'Riviere' },
                { label: 'City', value: 'Austin, TX' },
              ].map(({ label, value }) => (
                <div key={label} className="bg-black px-6 py-8 lg:px-10 lg:py-10">
                  <p className="font-body text-2xs text-white/30 uppercase tracking-[0.2em] mb-3">{label}</p>
                  <p className="font-display font-black uppercase text-white text-lg lg:text-2xl leading-tight">
                    {value}
                  </p>
                </div>
              ))}
            </div>
          </div>
          <div className="w-full h-px bg-white/10" />
        </section>

        {/* ── The Concept ── */}
        <section className="bg-black">
          <div
            className="py-20 lg:py-28"
            style={{
              background: 'radial-gradient(ellipse 70% 60% at 50% 50%, rgba(204,0,0,0.07) 0%, transparent 70%), #000',
            }}
          >
            <div className="container mx-auto px-6">
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-16 lg:gap-24 items-start max-w-5xl mx-auto">

                <AnimatedSection delay={0.1}>
                  <p className="font-body text-2xs text-gold uppercase tracking-[0.3em] mb-6">The Concept</p>
                  <h2
                    className="font-display font-black uppercase text-white leading-none mb-8"
                    style={{ fontSize: 'clamp(2.5rem, 6vw, 6rem)', letterSpacing: '-0.03em' }}
                  >
                    Two Worlds.<br /><span className="text-gold">One Room.</span>
                  </h2>
                  <div className="space-y-5 font-body text-base text-white/50 leading-relaxed">
                    <p>
                      American R&amp;B built the blueprint. British R&amp;B rewrote it.
                      Two traditions, two sounds, two ways of feeling the music — in one room, one night.
                    </p>
                    <p>
                      DJ sets move seamlessly between the two catalogs, letting the music speak for itself.
                      No borders. Just R&amp;B.
                    </p>
                  </div>
                </AnimatedSection>

                <AnimatedSection delay={0.2}>
                  <div className="space-y-0 border-t border-white/10">
                    {[
                      { label: 'Curated DJ Sets', desc: 'US and UK R&B catalogs woven together across the full night.' },
                      { label: 'Immersive Production', desc: 'Lighting, sound and atmosphere built to match the music.' },
                      { label: 'Special Guest', desc: 'To be announced. Sign up to hear first.' },
                    ].map(({ label, desc }) => (
                      <div key={label} className="py-6 border-b border-white/10">
                        <p
                          className="font-display font-black uppercase text-white leading-none mb-2"
                          style={{ fontSize: 'clamp(1.1rem, 2vw, 1.6rem)', letterSpacing: '-0.02em' }}
                        >
                          {label}
                        </p>
                        <p className="font-body text-sm text-white/35 leading-relaxed">{desc}</p>
                      </div>
                    ))}
                  </div>
                </AnimatedSection>

              </div>
            </div>
          </div>
          <div className="w-full h-px bg-white/10" />
        </section>

        {/* ── Special Guest Teaser ── */}
        <section className="bg-black">
          <div
            className="py-20 lg:py-24"
            style={{
              background: 'radial-gradient(ellipse 60% 50% at 50% 50%, rgba(204,0,0,0.09) 0%, transparent 70%), #000',
            }}
          >
            <div className="container mx-auto px-6">
              <AnimatedSection className="max-w-2xl mx-auto text-center">
                <div className="inline-flex items-center gap-2 border border-gold/40 px-4 py-2 mb-8">
                  <span className="w-1.5 h-1.5 rounded-full bg-gold animate-pulse flex-shrink-0" />
                  <span className="font-body text-2xs text-gold uppercase tracking-[0.25em]">Special Guest</span>
                </div>
                <h2
                  className="font-display font-black uppercase text-white leading-none mb-6"
                  style={{ fontSize: 'clamp(3rem, 7vw, 7rem)', letterSpacing: '-0.03em' }}
                >
                  To Be<br /><span className="text-gold">Announced.</span>
                </h2>
                <p className="font-body text-base text-white/45 leading-relaxed mb-10">
                  The list hears first. Sign up for exclusive presale access and be the first to know when the special guest is revealed.
                </p>
                <a
                  href="https://laylo.com/lovenrnb_/X16P9f"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center justify-center h-14 px-14 font-body text-sm font-bold uppercase tracking-[0.2em] text-white bg-gold hover:bg-gold-light transition-colors duration-200"
                >
                  Get Early Access
                </a>
                <p className="font-body text-2xs text-white/20 mt-6">
                  Riviere · Austin, TX · April 17, 2027
                </p>
              </AnimatedSection>
            </div>
          </div>
          <div className="w-full h-px bg-white/10" />
        </section>

      </main>
      <Footer />
    </>
  )
}
