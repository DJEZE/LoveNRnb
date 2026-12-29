import type { Metadata } from 'next'
import Image from 'next/image'
import { Navigation } from '@/components/Navigation'
import { Footer } from '@/components/Footer'
import { AnimatedSection } from '@/components/ui/AnimatedSection'

export const metadata: Metadata = {
  title: { absolute: "LoveNRnB: The Valentine's Experience | February 12, 2027" },
  description:
    "LoveNRnB: The Valentine's Experience. An intimate R&B night in Houston on Friday, February 12, 2027. DJ sets curated in the spirit of KWN and Summer Walker. VIP seating available.",
  openGraph: {
    type: 'website',
    siteName: 'LoveNRnB',
    url: './',
    title: "LoveNRnB: The Valentine's Experience",
    description:
      "Friday, February 12, 2027 · Houston, TX. An intimate R&B night with DJ sets inspired by KWN and Summer Walker. VIP seating available.",
    images: [
      {
        url: '/images/hero-concert.jpg',
        width: 2000,
        height: 1333,
        alt: "LoveNRnB: The Valentine's Experience",
      },
    ],
  },
  twitter: {
    card: 'summary_large_image',
    title: "LoveNRnB: The Valentine's Experience · Feb 12, 2027",
    description: "Houston, TX. An intimate R&B night. VIP seating available.",
    images: ['/images/hero-concert.jpg'],
  },
}

const DETAILS = [
  { label: 'Date', value: 'Friday, February 12, 2027' },
  { label: 'City', value: 'Houston, TX' },
  { label: 'Format', value: 'DJ-Led Experience' },
  { label: 'Vibe', value: 'Intimate R&B Night' },
]

const SOUNDS = [
  'KWN', 'Summer Walker', 'SZA', 'Kehlani',
  'Bryson Tiller', 'PARTYNEXTDOOR', 'and more',
]

export default function ValentinesPage() {
  return (
    <>
      <Navigation />
      <main className="bg-black min-h-screen">

        {/* ── Hero ── */}
        <section className="relative min-h-screen flex flex-col justify-center overflow-hidden">
          <div className="absolute inset-0">
            <Image
              src="/images/hero-concert.jpg"
              alt="LoveNRnB: The Valentine's Experience"
              fill
              sizes="100vw"
              className="object-cover object-center opacity-35"
              priority
            />
            <div
              className="absolute inset-0"
              style={{
                background: `
                  radial-gradient(ellipse 100% 60% at 50% 30%, rgba(204,0,0,0.25) 0%, rgba(140,0,0,0.08) 55%, transparent 75%),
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
                  Houston, TX · February 12, 2027
                </span>
              </div>

              <p className="font-body text-2xs text-gold uppercase tracking-[0.3em] mb-5">
                LoveNRnB Presents
              </p>

              <h1
                className="font-display font-black uppercase text-white leading-none mb-4"
                style={{ fontSize: 'clamp(3rem, 9vw, 9rem)', letterSpacing: '-0.03em' }}
              >
                The Valentine&apos;s<br />
                <span className="text-gold">Experience.</span>
              </h1>

              <p className="font-body text-xs text-gold/60 uppercase tracking-[0.3em] mb-10">
                An Intimate R&amp;B Night
              </p>

              <p className="font-body text-base lg:text-lg text-white/55 max-w-2xl leading-relaxed mb-14">
                Valentine&apos;s weekend in Houston. DJ sets curated in the spirit of KWN and Summer Walker,
                with music from SZA, Kehlani, Bryson Tiller, PARTYNEXTDOOR and more.
                An atmosphere built for the music.
              </p>

              <div className="flex flex-col sm:flex-row gap-4">
                <a
                  href="/e/lovenrnb-the-valentine-s-experience"
                  className="inline-flex items-center justify-center h-14 px-10 font-body text-sm font-bold uppercase tracking-[0.2em] text-white bg-gold hover:bg-gold-light transition-colors duration-200"
                >
                  Get Tickets
                </a>
                <a
                  href="/events"
                  className="inline-flex items-center justify-center h-14 px-10 font-body text-sm font-bold uppercase tracking-[0.2em] text-gold border border-gold/50 hover:border-gold hover:bg-gold/5 transition-all duration-200"
                >
                  All Events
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
              {DETAILS.map(({ label, value }) => (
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

        {/* ── Special Guest ── */}
        <section className="bg-black">
          <div className="container mx-auto px-6 py-16 lg:py-20">
            <AnimatedSection className="max-w-4xl mx-auto text-center">
              <p className="font-body text-2xs text-gold uppercase tracking-[0.3em] mb-6">Performing Live</p>
              <h2
                className="font-display font-black uppercase text-white leading-none mb-6"
                style={{ fontSize: 'clamp(2rem, 5vw, 5rem)', letterSpacing: '-0.03em' }}
              >
                Special Guest<br /><span className="text-gold">To Be Announced</span>
              </h2>
              <p className="font-body text-base text-white/40 max-w-xl mx-auto leading-relaxed">
                A live performance announcement is coming. Stay tuned.
              </p>
            </AnimatedSection>
          </div>
          <div className="w-full h-px bg-white/10" />
        </section>

        {/* ── The Sounds ── */}
        <section className="bg-black">
          <div
            className="py-20 lg:py-28"
            style={{
              background: 'radial-gradient(ellipse 70% 60% at 50% 50%, rgba(204,0,0,0.07) 0%, transparent 70%), #000',
            }}
          >
            <div className="container mx-auto px-6">
              <AnimatedSection className="max-w-4xl mx-auto">
                <p className="font-body text-2xs text-gold uppercase tracking-[0.3em] mb-6">The Sounds</p>
                <h2
                  className="font-display font-black uppercase text-white leading-none mb-8"
                  style={{ fontSize: 'clamp(2.5rem, 6vw, 6rem)', letterSpacing: '-0.03em' }}
                >
                  Every Song<br /><span className="text-gold">Hits Different.</span>
                </h2>
                <p className="font-body text-base lg:text-lg text-white/50 leading-relaxed mb-12 max-w-2xl">
                  DJ sets curated in the spirit of KWN and Summer Walker — two of R&amp;B&apos;s most distinct voices — alongside the sounds of SZA, Kehlani, Bryson Tiller, PARTYNEXTDOOR and more.
                  A battle of vibes. All night.
                </p>
                <div className="flex flex-wrap gap-3">
                  {SOUNDS.map((name) => (
                    <div key={name} className="border border-white/10 px-5 py-2.5">
                      <span className="font-body text-xs text-white/50 uppercase tracking-[0.15em]">{name}</span>
                    </div>
                  ))}
                </div>
              </AnimatedSection>
            </div>
          </div>
          <div className="w-full h-px bg-white/10" />
        </section>

        {/* ── Photo Gallery ── */}
        <section className="bg-black">
          <div className="container mx-auto px-6 py-16 lg:py-20">
            <AnimatedSection>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                <div className="relative aspect-[3/4] overflow-hidden">
                  <Image
                    src="/images/valentines-selfie.jpg"
                    alt="Guests at a LoveNRnB event"
                    fill
                    sizes="(max-width: 768px) 100vw, 33vw"
                    className="object-cover object-center"
                  />
                </div>
                <div className="relative aspect-[3/4] overflow-hidden md:mt-8">
                  <Image
                    src="/images/valentines-crowd.jpg"
                    alt="Guests at a LoveNRnB event"
                    fill
                    sizes="(max-width: 768px) 100vw, 33vw"
                    className="object-cover object-center"
                  />
                </div>
                <div className="relative aspect-[3/4] overflow-hidden">
                  <Image
                    src="/images/valentines-red-dress.jpg"
                    alt="Guest at a LoveNRnB event"
                    fill
                    sizes="(max-width: 768px) 100vw, 33vw"
                    className="object-cover object-center"
                  />
                </div>
                <div className="relative aspect-[3/4] overflow-hidden">
                  <Image
                    src="/images/valentines-heart-hands.webp"
                    alt="Guest in a black dress making a heart with her hands at LoveNRnB Valentine's"
                    fill
                    sizes="(max-width: 768px) 100vw, 33vw"
                    className="object-cover object-center"
                    loading="lazy"
                  />
                </div>
                <div className="relative aspect-[3/4] overflow-hidden md:mt-8">
                  <Image
                    src="/images/valentines-photo-booth-red-black.webp"
                    alt="Four friends in red and black dresses smiling at the LoveNRnB Valentine's photo wall"
                    fill
                    sizes="(max-width: 768px) 100vw, 33vw"
                    className="object-cover object-center"
                    loading="lazy"
                  />
                </div>
                <div className="relative aspect-[3/4] overflow-hidden">
                  <Image
                    src="/images/valentines-girls-drinks.webp"
                    alt="Friends posing with drinks at LoveNRnB Valentine's"
                    fill
                    sizes="(max-width: 768px) 100vw, 33vw"
                    className="object-cover object-center"
                    loading="lazy"
                  />
                </div>
                <div className="relative aspect-[3/4] overflow-hidden">
                  <Image
                    src="/images/valentines-group-guys.webp"
                    alt="Group of friends dressed up in black and blue at LoveNRnB Valentine's"
                    fill
                    sizes="(max-width: 768px) 100vw, 33vw"
                    className="object-cover object-center"
                    loading="lazy"
                  />
                </div>
                <div className="relative aspect-[3/4] overflow-hidden md:mt-8">
                  <Image
                    src="/images/valentines-dance-floor.webp"
                    alt="Packed dance floor at LoveNRnB Valentine's"
                    fill
                    sizes="(max-width: 768px) 100vw, 33vw"
                    className="object-cover object-center"
                    loading="lazy"
                  />
                </div>
              </div>
            </AnimatedSection>
          </div>
          <div className="w-full h-px bg-white/10" />
        </section>

        {/* ── Experience Details ── */}
        <section className="bg-black">
          <div className="container mx-auto px-6 py-20 lg:py-28">
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-16 lg:gap-24">

              <AnimatedSection delay={0.1}>
                <p className="font-body text-2xs text-gold uppercase tracking-[0.3em] mb-6">The Experience</p>
                <h2
                  className="font-display font-black uppercase text-white leading-none mb-8"
                  style={{ fontSize: 'clamp(2.5rem, 5vw, 5rem)', letterSpacing: '-0.03em' }}
                >
                  Intimate.<br /><span className="text-gold">Intentional.</span>
                </h2>
                <div className="space-y-5 font-body text-base text-white/50 leading-relaxed">
                  <p>
                    One room. R&amp;B all night.
                    This is LoveNRnB the way it was built — an atmosphere where the music is the event.
                  </p>
                  <p>
                    Valentine&apos;s weekend deserves something that actually feels like it.
                    Not a club night. Not a concert. Something in between, done right.
                  </p>
                  <p>
                    DJ-led experience from start to finish. The energy builds, the playlist hits,
                    and the room stays moving.
                  </p>
                </div>
              </AnimatedSection>

              <AnimatedSection delay={0.2}>
                <p className="font-body text-2xs text-gold uppercase tracking-[0.3em] mb-6">What to Expect</p>
                <div className="space-y-0 border-t border-white/10">
                  {[
                    { label: 'Intimate Venue', desc: 'A curated space — no bad spots, no wasted room.' },
                    { label: 'Reserved VIP Seating', desc: 'Elevated experience with reserved tables and premium positioning.' },
                    { label: 'DJ-Led From Start to Finish', desc: 'No breaks in the music. The set runs all night.' },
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
          <div className="w-full h-px bg-white/10" />
        </section>

        {/* ── CTA / Tickets ── */}
        <section className="bg-black">
          <div
            className="py-24 lg:py-32"
            style={{
              background: 'radial-gradient(ellipse 80% 60% at 50% 50%, rgba(204,0,0,0.1) 0%, transparent 70%), #000',
            }}
          >
            <div className="container mx-auto px-6">
              <AnimatedSection className="max-w-2xl mx-auto text-center">
                <p className="font-body text-2xs text-gold uppercase tracking-[0.3em] mb-6">
                  February 12, 2027
                </p>
                <h2
                  className="font-display font-black uppercase text-white leading-none mb-6"
                  style={{ fontSize: 'clamp(3rem, 7vw, 7rem)', letterSpacing: '-0.03em' }}
                >
                  Be in<br /><span className="text-gold">the Room.</span>
                </h2>
                <p className="font-body text-base text-white/50 leading-relaxed mb-10">
                  Houston, TX. Tickets available now.
                </p>
                <a
                  href="/e/lovenrnb-the-valentine-s-experience"
                  className="inline-flex items-center justify-center h-14 px-14 font-body text-sm font-bold uppercase tracking-[0.2em] text-white bg-gold hover:bg-gold-light transition-colors duration-200"
                >
                  Get Tickets
                </a>
                <p className="font-body text-2xs text-white/20 mt-6">
                  Tribecca · 2222 Emancipation Ave · Houston, TX · 21+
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
