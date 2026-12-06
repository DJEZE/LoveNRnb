'use client'

import { motion } from 'framer-motion'
import Image from 'next/image'
import { AnimatedSection, StaggerContainer, staggerChild } from '@/components/ui/AnimatedSection'

export function Experiences() {
  return (
    <section id="experiences" className="bg-black">
      <div className="w-full h-px bg-white/10" />

      <div className="container mx-auto px-6 py-16 lg:py-24">
        <AnimatedSection className="mb-12 lg:mb-16">
          <p className="font-body text-2xs text-gold uppercase tracking-[0.3em] mb-4">Our Experiences</p>
          <h2
            className="font-display font-black uppercase text-white leading-none"
            style={{ fontSize: 'clamp(3rem, 8vw, 8rem)', letterSpacing: '-0.03em' }}
          >
            Upcoming<br /><span className="text-gold">Events.</span>
          </h2>
        </AnimatedSection>

        <div className="w-full h-px bg-white/10 mb-12 lg:mb-16" />

        {/* Valentine's Experience — Feb 12 */}
        <div className="mb-6">
          <AnimatedSection>
            <div
              className="relative overflow-hidden border border-gold/40 p-10 lg:p-12"
              style={{ background: 'radial-gradient(ellipse 100% 70% at 50% 40%, rgba(204,0,0,0.15) 0%, rgba(140,0,0,0.05) 55%, transparent 80%)' }}
            >
              <div className="inline-flex items-center gap-2 border border-gold/40 px-4 py-2 mb-8">
                <span className="w-1.5 h-1.5 rounded-full bg-gold animate-pulse flex-shrink-0" />
                <span className="font-body text-2xs text-gold uppercase tracking-[0.25em]">Houston · Valentine&apos;s Weekend</span>
              </div>
              <p className="font-body text-2xs text-gold uppercase tracking-[0.3em] mb-3">Houston, Texas · February 12, 2027</p>
              <h3
                className="font-display font-black uppercase text-white leading-none mb-5"
                style={{ fontSize: 'clamp(2rem, 4vw, 4rem)', letterSpacing: '-0.03em' }}
              >
                The Valentine&apos;s<br />Experience
              </h3>
              <p className="font-body text-base text-white/50 leading-relaxed mb-3">
                DJ sets curated in the spirit of KWN and Summer Walker. SZA, Kehlani, Bryson Tiller, PARTYNEXTDOOR and more. Houston.
              </p>
              <p className="font-body text-xs text-white/25 uppercase tracking-[0.15em] mb-8">VIP Seating Available · DJ-Led Experience</p>
              <a
                href="/e/lovenrnb-the-valentine-s-experience"
                className="inline-flex items-center justify-center h-11 px-8 font-body text-xs font-semibold uppercase tracking-[0.15em] text-white bg-gold hover:bg-gold-light transition-colors duration-200"
              >
                Get Tickets
              </a>
            </div>
          </AnimatedSection>
        </div>

        {/* Austin — Feb 26 & Apr 17 */}
        <div className="mb-6">
          <AnimatedSection>
            <div
              className="relative overflow-hidden border border-gold/40 p-10 lg:p-12"
              style={{ background: 'radial-gradient(ellipse 100% 70% at 20% 50%, rgba(204,0,0,0.18) 0%, rgba(140,0,0,0.06) 55%, transparent 80%)' }}
            >
              <div className="absolute right-6 top-6 bottom-6 flex items-center pointer-events-none select-none" aria-hidden="true">
                <span className="font-display font-black uppercase text-white/[0.03] leading-none hidden lg:block" style={{ fontSize: 'clamp(5rem, 12vw, 11rem)', letterSpacing: '-0.04em' }}>
                  FEB<br />26
                </span>
              </div>
              <div className="relative z-10">
                <div className="inline-flex items-center gap-2 border border-gold/40 px-4 py-2 mb-8">
                  <span className="w-1.5 h-1.5 rounded-full bg-gold animate-pulse flex-shrink-0" />
                  <span className="font-body text-2xs text-gold uppercase tracking-[0.25em]">Just Announced · Austin, TX · Two Nights</span>
                </div>
                <p className="font-body text-2xs text-gold uppercase tracking-[0.3em] mb-3">LoveNRnB Live · Austin, TX · 2027</p>
                <h3
                  className="font-display font-black uppercase text-white leading-none mb-5"
                  style={{ fontSize: 'clamp(2rem, 4vw, 4.5rem)', letterSpacing: '-0.03em' }}
                >
                  Austin.<br /><span className="text-gold">Two Nights.</span>
                </h3>
                <p className="font-body text-base text-white/50 leading-relaxed mb-2">
                  Feb 26 — Drake vs. Chris Brown at Twins Rooftop.
                </p>
                <p className="font-body text-base text-white/40 leading-relaxed mb-2">
                  Apr 17 — US vs. UK R&amp;B at Rivere.
                </p>
                <p className="font-body text-xs text-white/25 uppercase tracking-[0.15em] mb-8">DJ-Led Experiences</p>
                <a
                  href="/live/austin"
                  className="inline-flex items-center justify-center h-11 px-8 font-body text-xs font-semibold uppercase tracking-[0.15em] text-white bg-gold hover:bg-gold-light transition-colors duration-200"
                >
                  Get Early Access
                </a>
              </div>
            </div>
          </AnimatedSection>
        </div>

        {/* New Orleans — Feb 27 */}
        <div className="mb-6">
          <AnimatedSection>
            <div
              className="relative overflow-hidden border border-gold/30 p-10 lg:p-12"
              style={{ background: 'radial-gradient(ellipse 60% 80% at 80% 50%, rgba(204,0,0,0.1) 0%, transparent 70%)' }}
            >
              <div className="inline-flex items-center gap-2 border border-gold/40 px-4 py-2 mb-8">
                <span className="w-1.5 h-1.5 rounded-full bg-gold animate-pulse flex-shrink-0" />
                <span className="font-body text-2xs text-gold uppercase tracking-[0.25em]">Just Announced</span>
              </div>
              <p className="font-body text-2xs text-gold uppercase tracking-[0.3em] mb-3">New Orleans, Louisiana · Feb 27, 2027</p>
              <h3
                className="font-display font-black uppercase text-white leading-none mb-5"
                style={{ fontSize: 'clamp(2rem, 4vw, 4rem)', letterSpacing: '-0.03em' }}
              >
                LoveNRnB Live<br />New Orleans
              </h3>
              <p className="font-body text-base text-white/50 leading-relaxed mb-8">
                The Concert &amp; Party Experience comes to New Orleans. Sign up for exclusive early access.
              </p>
              <a
                href="/live/new-orleans"
                className="inline-flex items-center justify-center h-11 px-8 font-body text-xs font-semibold uppercase tracking-[0.15em] text-white bg-gold hover:bg-gold-light transition-colors duration-200"
              >
                Get Early Access
              </a>
            </div>
          </AnimatedSection>
        </div>

        {/* Houston — Road to LoveNRnB Fest — Apr 3 */}
        <div className="mb-6">
          <AnimatedSection>
            <div
              className="relative overflow-hidden border border-gold/40 p-10 lg:p-12"
              style={{ background: 'radial-gradient(ellipse 100% 70% at 50% 40%, rgba(204,0,0,0.15) 0%, rgba(140,0,0,0.05) 55%, transparent 80%)' }}
            >
              <div className="inline-flex items-center gap-2 border border-gold/40 px-4 py-2 mb-8">
                <span className="w-1.5 h-1.5 rounded-full bg-gold animate-pulse flex-shrink-0" />
                <span className="font-body text-2xs text-gold uppercase tracking-[0.25em]">Houston, TX · NOTO Houston</span>
              </div>
              <p className="font-body text-2xs text-gold uppercase tracking-[0.3em] mb-3">LoveNRnB Live · Houston, Texas · April 3, 2027</p>
              <h3
                className="font-display font-black uppercase text-white leading-none mb-5"
                style={{ fontSize: 'clamp(2rem, 4vw, 4rem)', letterSpacing: '-0.03em' }}
              >
                Road to<br /><span className="text-gold">LoveNRnB Fest</span>
              </h3>
              <p className="font-body text-base text-white/50 leading-relaxed mb-8">
                The road to LoveNRnB Fest begins in Houston. Experience an unforgettable night of R&amp;B, curated DJ sets, live entertainment and a special guest to be announced.
              </p>
              <a
                href="/live/houston"
                className="inline-flex items-center justify-center h-11 px-8 font-body text-xs font-semibold uppercase tracking-[0.15em] text-white bg-gold hover:bg-gold-light transition-colors duration-200"
              >
                Get Early Access
              </a>
            </div>
          </AnimatedSection>
        </div>

        {/* Philadelphia — Drake vs. Kanye West — Apr 15 */}
        <div className="mb-12 lg:mb-16">
          <AnimatedSection>
            <div
              className="relative overflow-hidden border border-gold/40 p-10 lg:p-12"
              style={{ background: 'radial-gradient(ellipse 100% 70% at 20% 50%, rgba(204,0,0,0.18) 0%, rgba(140,0,0,0.06) 55%, transparent 80%)' }}
            >
              <div className="inline-flex items-center gap-2 border border-gold/40 px-4 py-2 mb-8">
                <span className="w-1.5 h-1.5 rounded-full bg-gold animate-pulse flex-shrink-0" />
                <span className="font-body text-2xs text-gold uppercase tracking-[0.25em]">Philadelphia, PA · NOTO Philadelphia</span>
              </div>
              <p className="font-body text-2xs text-gold uppercase tracking-[0.3em] mb-3">LoveNRnB Live · Philadelphia, PA · April 15, 2027</p>
              <h3
                className="font-display font-black uppercase text-white leading-none mb-5"
                style={{ fontSize: 'clamp(2rem, 4vw, 4.5rem)', letterSpacing: '-0.03em' }}
              >
                Drake vs.<br /><span className="text-gold">Kanye West</span>
              </h3>
              <p className="font-body text-base text-white/50 leading-relaxed mb-8">
                Two iconic catalogs. One unforgettable night. Experience a DJ-led celebration of Drake and Kanye West, featuring their biggest hits, timeless classics and fan favorites.
              </p>
              <a
                href="/live/philadelphia"
                className="inline-flex items-center justify-center h-11 px-8 font-body text-xs font-semibold uppercase tracking-[0.15em] text-white bg-gold hover:bg-gold-light transition-colors duration-200"
              >
                Get Early Access
              </a>
              <p className="font-body text-2xs text-white/20 mt-6">Drake and Kanye West will not be performing at this event.</p>
            </div>
          </AnimatedSection>
        </div>

        {/* Divider before experience explanations */}
        <div className="w-full h-px bg-white/10 mb-12 lg:mb-16" />

        {/* What we do — LoveNRnB Live vs Fest */}
        <AnimatedSection className="mb-10 lg:mb-12">
          <p className="font-body text-2xs text-gold uppercase tracking-[0.3em] mb-4">What We Do</p>
          <h2
            className="font-display font-black uppercase text-white leading-none"
            style={{ fontSize: 'clamp(2.5rem, 6vw, 6rem)', letterSpacing: '-0.03em' }}
          >
            Two Distinct<br /><span className="text-gold">Experiences.</span>
          </h2>
        </AnimatedSection>

        <StaggerContainer className="grid grid-cols-1 lg:grid-cols-2 gap-px bg-white/10 mb-12 lg:mb-16">
          {/* LoveNRnB Live */}
          <motion.div
            variants={staggerChild}
            className="bg-black p-10 lg:p-14 flex flex-col group"
          >
            <div className="w-8 h-0.5 bg-gold mb-8 group-hover:w-16 transition-all duration-500" />
            <p className="font-body text-2xs text-gold uppercase tracking-[0.3em] mb-4">Touring Nationally</p>
            <h3
              className="font-display font-black uppercase text-white leading-none mb-5"
              style={{ fontSize: 'clamp(2.5rem, 5vw, 5rem)', letterSpacing: '-0.03em' }}
            >
              LoveNRnB<br />Live
            </h3>
            <p className="font-body text-base text-white/50 leading-relaxed mb-3 flex-1">
              The Concert &amp; Party Experience. A traveling R&amp;B experience bringing live performances and nightlife together in cities across the country.
            </p>
            <p className="font-body text-xs text-white/30 uppercase tracking-[0.2em] mb-10">Austin · Feb 26 &amp; Apr 17 · New Orleans · Feb 27, 2027 · More cities to be announced</p>
            <a
              href="/live"
              className="inline-flex items-center justify-center h-12 px-8 font-body text-xs font-semibold uppercase tracking-[0.15em] text-gold border border-gold/40 hover:bg-gold/10 transition-colors duration-200 w-fit"
            >
              Explore LoveNRnB Live
            </a>
          </motion.div>

          {/* LoveNRnB Fest */}
          <motion.div
            variants={staggerChild}
            className="bg-black p-10 lg:p-14 flex flex-col group border-t lg:border-t-0 border-white/10"
          >
            <div className="w-8 h-0.5 bg-gold mb-8 group-hover:w-16 transition-all duration-500" />
            <p className="font-body text-2xs text-gold uppercase tracking-[0.3em] mb-4">Houston, Texas</p>
            <h3
              className="font-display font-black uppercase text-white leading-none mb-5"
              style={{ fontSize: 'clamp(2.5rem, 5vw, 5rem)', letterSpacing: '-0.03em' }}
            >
              LoveNRnB<br />Fest
            </h3>
            <p className="font-body text-base text-white/50 leading-relaxed mb-3 flex-1">
              Houston&apos;s Ultimate R&amp;B Experience. Our flagship festival bringing together live R&amp;B performances, emerging talent, DJs, and unforgettable moments.
            </p>
            <p className="font-body text-xs text-white/30 uppercase tracking-[0.2em] mb-10">Annual festival · Houston, TX</p>
            <a
              href="/fest"
              className="inline-flex items-center justify-center h-12 px-8 font-body text-xs font-semibold uppercase tracking-[0.15em] text-white bg-gold hover:bg-gold-light transition-colors duration-200 w-fit"
            >
              Explore the Fest
            </a>
          </motion.div>
        </StaggerContainer>

        {/* SXSW Feature */}
        <AnimatedSection>
          <div
            className="relative overflow-hidden border border-white/10 p-10 lg:p-14"
            style={{
              background: 'radial-gradient(ellipse 60% 80% at 80% 50%, rgba(204,0,0,0.08) 0%, transparent 70%)',
            }}
          >
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-8 items-center">
              <div>
                <div className="inline-flex items-center gap-2 border border-gold/40 px-4 py-2 mb-8">
                  <span className="w-1.5 h-1.5 rounded-full bg-gold animate-pulse-dot flex-shrink-0" />
                  <span className="font-body text-2xs text-gold uppercase tracking-[0.25em]">Featured Upcoming</span>
                </div>
                <div className="mb-6">
                  <Image
                    src="/images/sxsw-logo.png"
                    alt="SXSW"
                    width={2000}
                    height={461}
                    className="w-auto h-8 lg:h-10 object-contain"
                  />
                </div>
                <p className="font-body text-2xs text-gold uppercase tracking-[0.3em] mb-3">Austin, Texas · March 2027</p>
                <h3
                  className="font-display font-black uppercase text-white leading-none mb-5"
                  style={{ fontSize: 'clamp(2rem, 4vw, 4rem)', letterSpacing: '-0.03em' }}
                >
                  LoveNRnB Live<br />at SXSW 2027
                </h3>
                <p className="font-body text-base text-white/50 leading-relaxed mb-8">
                  LoveNRnB is officially presenting a music showcase at SXSW 2027, bringing rising R&amp;B talent and unforgettable performances to Austin.
                </p>
                <a
                  href="/events"
                  className="inline-flex items-center justify-center h-11 px-8 font-body text-xs font-semibold uppercase tracking-[0.15em] text-white bg-gold hover:bg-gold-light transition-colors duration-200"
                >
                  Learn More
                </a>
              </div>
              <div className="hidden lg:flex items-center justify-end">
                <div className="text-right">
                  <p
                    className="font-display font-black uppercase text-white/5 leading-none select-none"
                    style={{ fontSize: 'clamp(5rem, 12vw, 12rem)', letterSpacing: '-0.04em' }}
                  >
                    2027
                  </p>
                </div>
              </div>
            </div>
          </div>
        </AnimatedSection>
      </div>

      <div className="w-full h-px bg-white/10" />
    </section>
  )
}
