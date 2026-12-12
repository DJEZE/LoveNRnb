import type { Metadata } from 'next'
import Image from 'next/image'
import { Navigation } from '@/components/Navigation'
import { Footer } from '@/components/Footer'
import { AnimatedSection } from '@/components/ui/AnimatedSection'

export const metadata: Metadata = {
  title: 'Events — LoveNRnB',
  description:
    'Upcoming and past LoveNRnB events — LoveNRnB Fest, LoveNRnB Live tour, SXSW 2027 Official Showcase, and more R&B experiences across the country.',
}

export default function EventsPage() {
  return (
    <>
      <Navigation />
      <main className="bg-black min-h-screen pt-20">
        {/* ── Header ── */}
        <section className="bg-black">
          <div
            className="relative overflow-hidden"
            style={{
              background: `radial-gradient(ellipse 80% 60% at 50% 50%, rgba(204,0,0,0.15) 0%, rgba(140,0,0,0.06) 45%, transparent 70%), #000`,
            }}
          >
            <AnimatedSection className="container mx-auto px-6 py-20 lg:py-28">
              <p className="font-body text-2xs text-gold uppercase tracking-[0.3em] mb-6">
                Events
              </p>
              <h1
                className="font-display font-black uppercase text-white leading-none mb-6"
                style={{ fontSize: 'clamp(3.5rem, 10vw, 9rem)', letterSpacing: '-0.03em' }}
              >
                What&apos;s<br />Happening
              </h1>
              <p className="font-body text-base lg:text-lg text-white/50 max-w-xl leading-relaxed">
                Upcoming experiences and a look back at where we&apos;ve been.
              </p>
            </AnimatedSection>
          </div>
          <div className="w-full h-px bg-white/10" />
        </section>

        {/* ── Valentine's Experience Feature Card ── */}
        <section className="bg-black">
          <div className="container mx-auto px-6 py-16 lg:py-20">
            <div className="max-w-3xl mx-auto">

              {/* Valentine's Experience */}
              <AnimatedSection className="mb-6">
                <div
                  className="relative overflow-hidden border border-gold/40 p-8 lg:p-10"
                  style={{
                    background: 'radial-gradient(ellipse 100% 70% at 50% 40%, rgba(204,0,0,0.18) 0%, rgba(140,0,0,0.06) 55%, transparent 80%), #0a0a0a',
                  }}
                >
                  <div className="absolute right-0 top-0 bottom-0 flex items-center pr-6 pointer-events-none select-none" aria-hidden="true">
                    <span className="font-display font-black uppercase text-white/[0.04] leading-none hidden lg:block" style={{ fontSize: 'clamp(4rem, 9vw, 8rem)', letterSpacing: '-0.04em' }}>
                      FEB<br />12
                    </span>
                  </div>
                  <div className="relative z-10">
                    <div className="inline-flex items-center gap-2 border border-gold/40 px-3 py-1.5 mb-6">
                      <span className="w-1.5 h-1.5 rounded-full bg-gold animate-pulse flex-shrink-0" />
                      <span className="font-body text-2xs text-gold uppercase tracking-[0.2em]">Houston · Valentine&apos;s Weekend</span>
                    </div>
                    <p className="font-body text-2xs text-gold/60 uppercase tracking-[0.3em] mb-3">
                      LoveNRnB Presents · Houston, Texas
                    </p>
                    <h2
                      className="font-display font-black uppercase text-white leading-none mb-3"
                      style={{ fontSize: 'clamp(2.5rem, 6vw, 5rem)', letterSpacing: '-0.03em' }}
                    >
                      The Valentine&apos;s<br /><span className="text-gold">Experience.</span>
                    </h2>
                    <p className="font-body text-base text-white/50 leading-relaxed mb-3 max-w-md">
                      Friday, February 12, 2027. DJ sets curated in the spirit of KWN and Summer Walker,
                      featuring the sounds of SZA, Kehlani, Bryson Tiller, PARTYNEXTDOOR and more.
                    </p>
                    <p className="font-body text-xs text-white/30 uppercase tracking-[0.15em] mb-8">
                      VIP Seating Available · DJ-Led Experience · Special Guest To Be Announced
                    </p>
                    <a
                      href="/e/lovenrnb-the-valentine-s-experience"
                      className="inline-flex items-center justify-center px-10 font-body text-sm font-bold uppercase tracking-[0.2em] text-white bg-gold hover:bg-gold-light transition-colors duration-200"
                      style={{ height: '52px' }}
                    >
                      Get Tickets
                    </a>
                  </div>
                </div>
              </AnimatedSection>

            </div>
          </div>
          <div className="w-full h-px bg-white/10" />
        </section>

        {/* ── Austin Feb 26 — Drake vs. Chris Brown ── */}
        <section className="bg-black">
          <div className="container mx-auto px-6 py-16 lg:py-20">
            <div className="max-w-3xl mx-auto">
              <AnimatedSection>
                <div
                  className="relative overflow-hidden border border-gold/40 p-8 lg:p-10"
                  style={{
                    background: 'radial-gradient(ellipse 100% 70% at 20% 50%, rgba(204,0,0,0.18) 0%, rgba(140,0,0,0.06) 55%, transparent 80%), #0a0a0a',
                  }}
                >
                  <div className="absolute right-0 top-0 bottom-0 flex items-center pr-6 pointer-events-none select-none" aria-hidden="true">
                    <span className="font-display font-black uppercase text-white/[0.04] leading-none hidden lg:block" style={{ fontSize: 'clamp(4rem, 9vw, 8rem)', letterSpacing: '-0.04em' }}>
                      FEB<br />26
                    </span>
                  </div>
                  <div className="relative z-10">
                    <div className="inline-flex items-center gap-2 border border-gold/40 px-3 py-1.5 mb-6">
                      <span className="w-1.5 h-1.5 rounded-full bg-gold animate-pulse flex-shrink-0" />
                      <span className="font-body text-2xs text-gold uppercase tracking-[0.2em]">Just Announced · Austin, TX</span>
                    </div>
                    <p className="font-body text-2xs text-gold/60 uppercase tracking-[0.3em] mb-3">
                      LoveNRnB Live · Twins Rooftop · Austin, Texas
                    </p>
                    <h2
                      className="font-display font-black uppercase text-white leading-none mb-3"
                      style={{ fontSize: 'clamp(2.5rem, 6vw, 5rem)', letterSpacing: '-0.03em' }}
                    >
                      Drake vs.<br /><span className="text-gold">Chris Brown.</span>
                    </h2>
                    <p className="font-body text-base text-white/50 leading-relaxed mb-3 max-w-md">
                      Friday, February 26, 2027. Two icons. Countless hits. One unforgettable night at Twins Rooftop, Austin.
                    </p>
                    <p className="font-body text-xs text-white/30 uppercase tracking-[0.15em] mb-8">
                      DJ-Led Experience · No Artist Appearances Scheduled
                    </p>
                    <a
                      href="/live/austin"
                      className="inline-flex items-center justify-center px-10 font-body text-sm font-bold uppercase tracking-[0.2em] text-white bg-gold hover:bg-gold-light transition-colors duration-200"
                      style={{ height: '52px' }}
                    >
                      Get Early Access
                    </a>
                  </div>
                </div>
              </AnimatedSection>
            </div>
          </div>
          <div className="w-full h-px bg-white/10" />
        </section>

        {/* ── New Orleans Feature Card ── */}
        <section className="bg-black">
          <div className="container mx-auto px-6 py-16 lg:py-20">
            <div className="max-w-3xl mx-auto">

              {/* New Orleans */}
              <AnimatedSection>
                <div
                  className="relative overflow-hidden border border-gold/30 p-8 lg:p-10"
                  style={{
                    background: 'radial-gradient(ellipse 80% 70% at 80% 50%, rgba(204,0,0,0.12) 0%, rgba(140,0,0,0.04) 55%, transparent 75%), #0a0a0a',
                  }}
                >
                  <div className="absolute right-0 top-0 bottom-0 flex items-center pr-6 pointer-events-none select-none" aria-hidden="true">
                    <span className="font-display font-black uppercase text-white/[0.04] leading-none hidden lg:block" style={{ fontSize: 'clamp(4rem, 9vw, 8rem)', letterSpacing: '-0.04em' }}>
                      FEB<br />27
                    </span>
                  </div>
                  <div className="relative z-10">
                    <div className="inline-flex items-center gap-2 border border-gold/40 px-3 py-1.5 mb-6">
                      <span className="w-1.5 h-1.5 rounded-full bg-gold animate-pulse flex-shrink-0" />
                      <span className="font-body text-2xs text-gold uppercase tracking-[0.2em]">Just Announced</span>
                    </div>
                    <p className="font-body text-2xs text-gold/60 uppercase tracking-[0.3em] mb-3">
                      LoveNRnB Live · New Orleans, Louisiana
                    </p>
                    <h2
                      className="font-display font-black uppercase text-white leading-none mb-3"
                      style={{ fontSize: 'clamp(2.5rem, 6vw, 5rem)', letterSpacing: '-0.03em' }}
                    >
                      New Orleans,<br /><span className="text-gold">Feb 27.</span>
                    </h2>
                    <p className="font-body text-base text-white/50 leading-relaxed mb-8 max-w-md">
                      The Concert &amp; Party Experience comes to New Orleans for a celebration of 2000s vs. 2010s R&amp;B featuring a special guest to be announced.
                    </p>
                    <a
                      href="/live/new-orleans"
                      className="inline-flex items-center justify-center px-10 font-body text-sm font-bold uppercase tracking-[0.2em] text-white bg-gold hover:bg-gold-light transition-colors duration-200"
                      style={{ height: '52px' }}
                    >
                      Get Early Access
                    </a>
                  </div>
                </div>
              </AnimatedSection>

            </div>
          </div>
          <div className="w-full h-px bg-white/10" />
        </section>

        {/* ── SXSW 2027 — March ── */}
        <section className="bg-black">
          <div className="container mx-auto px-6 py-16 lg:py-24">
            <AnimatedSection className="max-w-3xl mx-auto">
              {/* SXSW Logo */}
              <div className="mb-10">
                <Image
                  src="/images/sxsw-logo.png"
                  alt="SXSW"
                  width={220}
                  height={51}
                  sizes="200px"
                  className="w-auto h-10 lg:h-14 object-contain"
                />
              </div>

              {/* Badge */}
              <div className="inline-flex items-center gap-2 border border-gold/40 px-4 py-2 mb-10">
                <span className="w-1.5 h-1.5 rounded-full bg-gold animate-pulse-dot flex-shrink-0" />
                <span className="font-body text-2xs text-gold uppercase tracking-[0.25em]">
                  Official SXSW Music Showcase Presenter
                </span>
              </div>

              <p className="font-body text-2xs text-gold uppercase tracking-[0.3em] mb-4">
                Austin, Texas · March 15–21, 2027
              </p>
              <h2
                className="font-display font-black uppercase text-white leading-none mb-8"
                style={{ fontSize: 'clamp(2.5rem, 7vw, 6rem)', letterSpacing: '-0.03em' }}
              >
                LoveNRnB<br />at SXSW 2027
              </h2>

              <div className="space-y-5 mb-12">
                <p className="font-body text-base text-white/60 leading-relaxed">
                  LoveNRnB is officially headed to South by Southwest.
                </p>
                <p className="font-body text-base text-white/60 leading-relaxed">
                  Since 2022, we&apos;ve been creating experiences that bring R&amp;B lovers together while providing a platform for the next generation of artists. In 2027, we&apos;re taking that mission to Austin as an official SXSW Music Showcase Presenter.
                </p>
                <p className="font-body text-base text-white/60 leading-relaxed">
                  Expect a curated showcase highlighting emerging R&amp;B talent, fresh sounds, and artists shaping the future of the genre.
                </p>
                <p className="font-body text-sm text-white/40 leading-relaxed">
                  Official showcase date, venue, and artist lineup coming soon.
                </p>
              </div>

              <div className="border border-white/10 p-8 lg:p-10">
                <p className="font-body text-2xs text-gold uppercase tracking-[0.3em] mb-3">
                  Sponsorship &amp; Partnership Opportunities
                </p>
                <p className="font-body text-sm text-white/50 leading-relaxed mb-6">
                  Interested in partnering with LoveNRnB at SXSW 2027? For sponsorships, brand partnerships, and general inquiries:
                </p>
                <a
                  href="mailto:eze@lovenrnb.com"
                  className="inline-flex items-center justify-center h-11 px-8 font-body text-xs font-semibold uppercase tracking-[0.2em] text-white bg-gold hover:bg-gold-light transition-colors duration-200"
                >
                  eze@lovenrnb.com
                </a>
              </div>
            </AnimatedSection>
          </div>

          <div className="w-full h-px bg-white/10" />
        </section>

        {/* ── Houston Apr 3 — Road to LoveNRnB Fest ── */}
        <section className="bg-black">
          <div className="container mx-auto px-6 py-16 lg:py-20">
            <div className="max-w-3xl mx-auto">
              <AnimatedSection>
                <div
                  className="relative overflow-hidden border border-gold/40 p-8 lg:p-10"
                  style={{
                    background: 'radial-gradient(ellipse 100% 70% at 20% 50%, rgba(204,0,0,0.18) 0%, rgba(140,0,0,0.06) 55%, transparent 80%), #0a0a0a',
                  }}
                >
                  <div className="absolute right-0 top-0 bottom-0 flex items-center pr-6 pointer-events-none select-none" aria-hidden="true">
                    <span className="font-display font-black uppercase text-white/[0.04] leading-none hidden lg:block" style={{ fontSize: 'clamp(4rem, 9vw, 8rem)', letterSpacing: '-0.04em' }}>
                      APR<br />3
                    </span>
                  </div>
                  <div className="relative z-10">
                    <div className="inline-flex items-center gap-2 border border-gold/40 px-3 py-1.5 mb-6">
                      <span className="w-1.5 h-1.5 rounded-full bg-gold animate-pulse flex-shrink-0" />
                      <span className="font-body text-2xs text-gold uppercase tracking-[0.2em]">Houston, TX · NOTO Houston</span>
                    </div>
                    <p className="font-body text-2xs text-gold/60 uppercase tracking-[0.3em] mb-3">
                      LoveNRnB Live · Houston, Texas
                    </p>
                    <h2
                      className="font-display font-black uppercase text-white leading-none mb-3"
                      style={{ fontSize: 'clamp(2.5rem, 6vw, 5rem)', letterSpacing: '-0.03em' }}
                    >
                      Road to<br /><span className="text-gold">LoveNRnB Fest.</span>
                    </h2>
                    <p className="font-body text-base text-white/50 leading-relaxed mb-3 max-w-md">
                      Saturday, April 3, 2027. The road to LoveNRnB Fest begins in Houston — 2000s vs. 2010s, curated DJ sets, live entertainment and a special guest TBA.
                    </p>
                    <p className="font-body text-xs text-white/30 uppercase tracking-[0.15em] mb-8">
                      Road to LoveNRnB Fest · 2000s vs. 2010s · Special Guest To Be Announced
                    </p>
                    <a
                      href="/live/houston"
                      className="inline-flex items-center justify-center px-10 font-body text-sm font-bold uppercase tracking-[0.2em] text-white bg-gold hover:bg-gold-light transition-colors duration-200"
                      style={{ height: '52px' }}
                    >
                      Get Early Access
                    </a>
                  </div>
                </div>
              </AnimatedSection>
            </div>
          </div>
          <div className="w-full h-px bg-white/10" />
        </section>

        {/* ── Philadelphia Apr 15 — Drake vs. Kanye West ── */}
        <section className="bg-black">
          <div className="container mx-auto px-6 py-16 lg:py-20">
            <div className="max-w-3xl mx-auto">
              <AnimatedSection>
                <div
                  className="relative overflow-hidden border border-gold/40 p-8 lg:p-10"
                  style={{
                    background: 'radial-gradient(ellipse 100% 70% at 80% 50%, rgba(204,0,0,0.18) 0%, rgba(140,0,0,0.06) 55%, transparent 80%), #0a0a0a',
                  }}
                >
                  <div className="absolute right-0 top-0 bottom-0 flex items-center pr-6 pointer-events-none select-none" aria-hidden="true">
                    <span className="font-display font-black uppercase text-white/[0.04] leading-none hidden lg:block" style={{ fontSize: 'clamp(4rem, 9vw, 8rem)', letterSpacing: '-0.04em' }}>
                      APR<br />15
                    </span>
                  </div>
                  <div className="relative z-10">
                    <div className="inline-flex items-center gap-2 border border-gold/40 px-3 py-1.5 mb-6">
                      <span className="w-1.5 h-1.5 rounded-full bg-gold animate-pulse flex-shrink-0" />
                      <span className="font-body text-2xs text-gold uppercase tracking-[0.2em]">Philadelphia, PA · NOTO Philadelphia</span>
                    </div>
                    <p className="font-body text-2xs text-gold/60 uppercase tracking-[0.3em] mb-3">
                      LoveNRnB Live · Philadelphia, Pennsylvania
                    </p>
                    <h2
                      className="font-display font-black uppercase text-white leading-none mb-3"
                      style={{ fontSize: 'clamp(2.5rem, 6vw, 5rem)', letterSpacing: '-0.03em' }}
                    >
                      Drake vs.<br /><span className="text-gold">Kanye West.</span>
                    </h2>
                    <p className="font-body text-base text-white/50 leading-relaxed mb-3 max-w-md">
                      Thursday, April 15, 2027. Two iconic catalogs. One unforgettable night at NOTO Philadelphia.
                    </p>
                    <p className="font-body text-xs text-white/30 uppercase tracking-[0.15em] mb-8">
                      DJ-Led Experience · No Artist Appearances Scheduled
                    </p>
                    <a
                      href="/live/philadelphia"
                      className="inline-flex items-center justify-center px-10 font-body text-sm font-bold uppercase tracking-[0.2em] text-white bg-gold hover:bg-gold-light transition-colors duration-200"
                      style={{ height: '52px' }}
                    >
                      Get Early Access
                    </a>
                    <p className="font-body text-2xs text-white/20 mt-4">Drake and Kanye West will not be performing at this event.</p>
                  </div>
                </div>
              </AnimatedSection>
            </div>
          </div>
          <div className="w-full h-px bg-white/10" />
        </section>

        {/* ── Austin Feature Card ── */}
        <section className="bg-black">
          <div className="container mx-auto px-6 py-16 lg:py-20">
            <div className="max-w-3xl mx-auto">
              <AnimatedSection>
                <div
                  className="relative overflow-hidden border border-gold/30 p-8 lg:p-10"
                  style={{
                    background: 'radial-gradient(ellipse 80% 70% at 80% 50%, rgba(204,0,0,0.12) 0%, rgba(140,0,0,0.04) 55%, transparent 75%), #0a0a0a',
                  }}
                >
                  <div className="absolute right-0 top-0 bottom-0 flex items-center pr-6 pointer-events-none select-none" aria-hidden="true">
                    <span className="font-display font-black uppercase text-white/[0.04] leading-none hidden lg:block" style={{ fontSize: 'clamp(4rem, 9vw, 8rem)', letterSpacing: '-0.04em' }}>
                      APR<br />17
                    </span>
                  </div>
                  <div className="relative z-10">
                    <div className="inline-flex items-center gap-2 border border-gold/40 px-3 py-1.5 mb-6">
                      <span className="w-1.5 h-1.5 rounded-full bg-gold animate-pulse flex-shrink-0" />
                      <span className="font-body text-2xs text-gold uppercase tracking-[0.2em]">Just Announced</span>
                    </div>
                    <p className="font-body text-2xs text-gold/60 uppercase tracking-[0.3em] mb-3">
                      LoveNRnB Live · Austin, Texas · Riviere Austin
                    </p>
                    <h2
                      className="font-display font-black uppercase text-white leading-none mb-3"
                      style={{ fontSize: 'clamp(2.5rem, 6vw, 5rem)', letterSpacing: '-0.03em' }}
                    >
                      US vs. UK<br /><span className="text-gold">R&amp;B.</span>
                    </h2>
                    <p className="font-body text-base text-white/50 leading-relaxed mb-3 max-w-md">
                      Two cultures. Two sounds. One unforgettable night. April 17, 2027 at Riviere Austin.
                    </p>
                    <p className="font-body text-xs text-white/30 uppercase tracking-[0.15em] mb-8">
                      Special Guest To Be Announced
                    </p>
                    <a
                      href="https://laylo.com/lovenrnb_/X16P9f"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center justify-center px-10 font-body text-sm font-bold uppercase tracking-[0.2em] text-white bg-gold hover:bg-gold-light transition-colors duration-200"
                      style={{ height: '52px' }}
                    >
                      Get Early Access
                    </a>
                  </div>
                </div>
              </AnimatedSection>
            </div>
          </div>
          <div className="w-full h-px bg-white/10" />
        </section>

        {/* ── More Upcoming Experiences ── */}
        <section className="bg-black">
          <div className="container mx-auto px-6 py-16 lg:py-24">
            <AnimatedSection className="max-w-3xl mx-auto">
              <p className="font-body text-2xs text-gold uppercase tracking-[0.3em] mb-10">
                More Upcoming
              </p>

              <div className="space-y-0">
                {/* LoveNRnB Live — general */}
                <div className="border-t border-white/10 py-10">
                  <div className="flex items-start justify-between gap-6">
                    <div>
                      <h3
                        className="font-display font-black uppercase text-white leading-none mb-4"
                        style={{ fontSize: 'clamp(1.8rem, 4vw, 3rem)', letterSpacing: '-0.02em' }}
                      >
                        LoveNRnB Live 2027
                      </h3>
                      <p className="font-body text-xs text-white/30 uppercase tracking-[0.2em] mb-3">
                        More Cities To Be Announced
                      </p>
                      <p className="font-body text-base text-white/50 leading-relaxed mb-5">
                        Our traveling concert-party experience hits the road in 2027.
                      </p>
                      <a href="/live" className="font-body text-xs text-gold uppercase tracking-[0.15em] hover:text-gold-light transition-colors">
                        Learn More →
                      </a>
                    </div>
                    <div className="flex-shrink-0 hidden sm:flex items-center border border-gold/30 px-3 py-1.5">
                      <span className="font-body text-2xs text-gold uppercase tracking-[0.2em]">2027</span>
                    </div>
                  </div>
                </div>

                {/* LoveNRnB Fest */}
                <div className="border-t border-white/10 py-10">
                  <div className="flex items-start justify-between gap-6">
                    <div>
                      <h3
                        className="font-display font-black uppercase text-white leading-none mb-4"
                        style={{ fontSize: 'clamp(1.8rem, 4vw, 3rem)', letterSpacing: '-0.02em' }}
                      >
                        LoveNRnB Fest 2027
                      </h3>
                      <p className="font-body text-xs text-white/30 uppercase tracking-[0.2em] mb-3">
                        Houston, TX
                      </p>
                      <p className="font-body text-base text-white/50 leading-relaxed mb-5">
                        Our annual Houston R&amp;B festival returns. Date and lineup coming soon.
                      </p>
                      <a href="https://laylo.com/lovenrnb_/X16P9f" target="_blank" rel="noopener noreferrer" className="font-body text-xs text-gold uppercase tracking-[0.15em] hover:text-gold-light transition-colors">
                        Get Notified →
                      </a>
                    </div>
                    <div className="flex-shrink-0 hidden sm:flex items-center border border-gold/30 px-3 py-1.5">
                      <span className="font-body text-2xs text-gold uppercase tracking-[0.2em]">2027</span>
                    </div>
                  </div>
                </div>

                <div className="border-t border-white/10" />
              </div>
            </AnimatedSection>
          </div>
        </section>

        {/* ── Past Events ── */}
        <section className="bg-black">
          <div className="w-full h-px bg-white/10" />
          <div className="container mx-auto px-6 py-16 lg:py-24">
            <AnimatedSection className="mb-12">
              <p className="font-body text-2xs text-gold uppercase tracking-[0.3em] mb-4">Past Events</p>
              <h2
                className="font-display font-black uppercase text-white leading-none"
                style={{ fontSize: 'clamp(2.5rem, 6vw, 6rem)', letterSpacing: '-0.03em' }}
              >
                Where We&apos;ve<br /><span className="text-gold">Been.</span>
              </h2>
            </AnimatedSection>

            <div className="space-y-0 max-w-3xl">
              <div className="border-t border-white/10 py-10 flex items-start justify-between gap-6">
                <div>
                  <h3
                    className="font-display font-black uppercase text-white leading-none mb-3"
                    style={{ fontSize: 'clamp(1.8rem, 4vw, 3rem)', letterSpacing: '-0.02em' }}
                  >
                    LoveNRnB Fest 2026
                  </h3>
                  <p className="font-body text-xs text-white/30 uppercase tracking-[0.2em] mb-4">
                    November 21, 2026 · Rich&apos;s Houston
                  </p>
                  <p className="font-body text-sm text-white/40 leading-relaxed mb-5">
                    1,000+ attendees · 1M+ social media views · Jacquees, Kaash Paige &amp; more
                  </p>
                  <a href="/recaps" className="font-body text-xs text-gold uppercase tracking-[0.15em] hover:text-gold-light transition-colors">
                    View Recap →
                  </a>
                </div>
                <div className="flex-shrink-0 hidden sm:block">
                  <div className="border border-white/10 px-4 py-2">
                    <p className="font-body text-2xs text-white/25 uppercase tracking-[0.2em]">Nov 2026</p>
                  </div>
                </div>
              </div>

              <div className="border-t border-white/10" />
            </div>
          </div>
        </section>
      </main>
      <Footer />
    </>
  )
}
