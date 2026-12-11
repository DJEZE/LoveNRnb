import type { Metadata } from 'next'
import Image from 'next/image'
import { AnimatedSection } from '@/components/ui/AnimatedSection'

export const metadata: Metadata = {
  title: 'OffTheWall — Bring Your Swag. Leave Your Ego.',
  description: 'OffTheWall is bringing the party back. Hip-Hop, R&B, Bounce, Afrobeats, Dancehall, House and everything in between. Come as you are, bring your energy and get OffTheWall. 21+.',
  openGraph: {
    title: 'OffTheWall — Bring Your Swag. Leave Your Ego.',
    description: 'Real music. Real people. Real parties. Hip-Hop • R&B • Bounce • Afrobeats • Dancehall • House. 21+.',
    images: [{ url: '/images/offthewall-logo.png', width: 1200, height: 630 }],
  },
}

const GENRES = ['Hip-Hop', 'R&B', 'Bounce', 'Afrobeats', 'Dancehall', 'House', 'Dance Music']

export default function OffTheWallPage() {
  return (
    <main className="bg-black min-h-screen pt-28">

        {/* Hero */}
        <section
          className="relative overflow-hidden min-h-[70vh] flex items-center"
          style={{
            background: `radial-gradient(ellipse 80% 60% at 50% 40%, rgba(217,70,239,0.14) 0%, rgba(162,28,175,0.05) 50%, transparent 70%), #000`,
          }}
        >
          <div className="container mx-auto px-6 py-20 lg:py-32">
            <AnimatedSection>
              <div className="mb-8">
                <Image
                  src="/images/offthewall-logo.png"
                  alt="OffTheWall"
                  width={560}
                  height={280}
                  sizes="(max-width: 768px) 340px, 560px"
                  className="h-40 lg:h-64 w-auto object-contain"
                  priority
                />
              </div>
<h1
                className="font-display font-black uppercase text-white leading-none mb-6"
                style={{ fontSize: 'clamp(3.5rem, 10vw, 9rem)', letterSpacing: '-0.03em' }}
              >
                Too Much Swag.<br />
                <span className="text-otw">Never Too Cool To Dance.</span>
              </h1>
              <p className="font-body text-base lg:text-lg text-white/50 max-w-xl leading-relaxed mb-4">
                Real music. Real people. Real parties.
              </p>
              <p className="font-body text-base lg:text-lg text-white/50 max-w-xl leading-relaxed mb-10">
                From Hip-Hop and R&amp;B to Bounce, Afrobeats, Dancehall, House and everything in between. Come as you are, bring your energy and get OffTheWall. Everyone is welcome. 21+.
              </p>

              <div className="flex flex-wrap gap-2 mb-10">
                {GENRES.map((genre) => (
                  <span
                    key={genre}
                    className="font-body text-2xs uppercase tracking-[0.2em] border border-otw/40 text-otw px-4 py-2"
                  >
                    {genre}
                  </span>
                ))}
              </div>

              <div className="flex flex-wrap gap-4">
                <a
                  href="/offthewall/events"
                  className="inline-flex items-center justify-center h-12 px-10 font-body text-sm font-bold uppercase tracking-[0.2em] text-white bg-otw hover:bg-otw-light transition-colors duration-200"
                >
                  Upcoming Events
                </a>
                <a
                  href="https://laylo.com/lovenrnb_/X16P9f"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center justify-center h-12 px-10 font-body text-sm font-bold uppercase tracking-[0.2em] text-white border border-otw/40 hover:border-otw transition-colors duration-200"
                >
                  Join the Community
                </a>
              </div>
            </AnimatedSection>
          </div>
          <div className="absolute bottom-0 left-0 right-0 h-px bg-white/10" />
        </section>

        {/* About */}
        <section className="bg-black">
          <div className="container mx-auto px-6 py-16 lg:py-24">
            <div className="grid lg:grid-cols-2 gap-12 lg:gap-20 items-center max-w-5xl mx-auto">
              <AnimatedSection>
                <p className="font-body text-2xs text-otw uppercase tracking-[0.3em] mb-5">About OffTheWall</p>
                <h2
                  className="font-display font-black uppercase text-white leading-none mb-6"
                  style={{ fontSize: 'clamp(3rem, 7vw, 6rem)', letterSpacing: '-0.03em' }}
                >
                  We&apos;re Bringing<br />
                  <span className="text-otw">The Party Back.</span>
                </h2>
                <div className="space-y-4">
                  <p className="font-body text-base text-white/60 leading-relaxed">
                    OffTheWall is for the people who love good music, aren&apos;t afraid to dance and know how to have a good time. We&apos;re bringing different cultures, communities and sounds together on one dance floor.
                  </p>
                  <p className="font-body text-base text-white/60 leading-relaxed">
                    No standing around trying to look cool. No egos. No boundaries between genres. Just good energy, good people and undeniable swag.
                  </p>
                  <p className="font-body text-base text-white/60 leading-relaxed">
                    We don&apos;t do ordinary nights. We get OffTheWall. A sister company to LoveNRnB.
                  </p>
                </div>
              </AnimatedSection>

              <AnimatedSection>
                <div className="space-y-0 border-t border-white/10">
                  {[
                    { label: 'The Music', value: 'Hip-Hop · R&B · Bounce · Afrobeats · Dancehall · House' },
                    { label: 'The Vibe', value: 'Swag. Movement. No egos. All genres. All people.' },
                  ].map(({ label, value }) => (
                    <div key={label} className="border-b border-white/10 py-5">
                      <p className="font-body text-2xs text-otw uppercase tracking-[0.2em] mb-1">{label}</p>
                      <p className="font-body text-sm text-white/60">{value}</p>
                    </div>
                  ))}
                </div>
              </AnimatedSection>
            </div>
          </div>
          <div className="w-full h-px bg-white/10" />
        </section>

        {/* Events teaser */}
        <section className="bg-black">
          <div className="container mx-auto px-6 py-16 lg:py-24">
            <AnimatedSection className="text-center max-w-2xl mx-auto">
              <p className="font-body text-2xs text-otw uppercase tracking-[0.3em] mb-5">What&apos;s Next</p>
              <h2
                className="font-display font-black uppercase text-white leading-none mb-6"
                style={{ fontSize: 'clamp(3rem, 7vw, 6rem)', letterSpacing: '-0.03em' }}
              >
                Come<br />
                <span className="text-otw">Outside.</span>
              </h2>
              <p className="font-body text-base text-white/50 leading-relaxed mb-10">
                Find your next reason to hit the dance floor. From our signature parties to collaborative experiences and official afterparties, we&apos;re keeping the energy going.
              </p>
              <a
                href="/offthewall/events"
                className="inline-flex items-center justify-center h-12 px-10 font-body text-sm font-bold uppercase tracking-[0.2em] text-white bg-otw hover:bg-otw-light transition-colors duration-200"
              >
                See All Events
              </a>
            </AnimatedSection>
          </div>
          <div className="w-full h-px bg-white/10" />
        </section>

        {/* Collaborative Experiences */}
        <section className="bg-black">
          <div className="container mx-auto px-6 py-16 lg:py-24">
            <AnimatedSection className="mb-12">
              <p className="font-body text-2xs text-otw uppercase tracking-[0.3em] mb-4">OffTheWall × LoveNRnB</p>
              <h2
                className="font-display font-black uppercase text-white leading-none"
                style={{ fontSize: 'clamp(2.5rem, 6vw, 6rem)', letterSpacing: '-0.03em' }}
              >
                Different Sounds.<br />
                <span className="text-otw">Same Energy.</span>
              </h2>
            </AnimatedSection>

            <div className="max-w-3xl space-y-0 border-t border-white/10">
              {[
                {
                  title: 'Drake vs. Kanye West',
                  subtitle: 'OffTheWall × LoveNRnB',
                  desc: 'Two of the greatest catalogs in Hip-Hop. One dance floor. One undeniable night.',
                  badge: 'Collab Experience',
                },
                {
                  title: 'LoveNRnB Fest Official Afterparty',
                  subtitle: 'OffTheWall × LoveNRnB',
                  desc: 'Two brands bringing people together through music, culture and unforgettable nights.',
                  badge: 'Festival Afterparty',
                },
                {
                  title: 'Concert Afterparties',
                  subtitle: 'OffTheWall',
                  desc: 'The energy doesn\'t stop when the show ends. Official afterparties for major tours and concerts.',
                  badge: 'Afterparty',
                },
              ].map(({ title, subtitle, desc, badge }) => (
                <div key={title} className="border-b border-white/10 py-8 flex items-start justify-between gap-6">
                  <div>
                    <p className="font-body text-2xs text-otw/60 uppercase tracking-[0.2em] mb-2">{subtitle}</p>
                    <h3
                      className="font-display font-black uppercase text-white leading-none mb-3"
                      style={{ fontSize: 'clamp(1.5rem, 3vw, 2.5rem)', letterSpacing: '-0.02em' }}
                    >
                      {title}
                    </h3>
                    <p className="font-body text-sm text-white/50 leading-relaxed">{desc}</p>
                  </div>
                  <div className="flex-shrink-0 hidden sm:block">
                    <span className="font-body text-2xs text-otw uppercase tracking-[0.15em] border border-otw/30 px-3 py-1.5 whitespace-nowrap">
                      {badge}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </div>
          <div className="w-full h-px bg-white/10" />
        </section>

        {/* Recap teaser */}
        <section className="bg-black">
          <div className="container mx-auto px-6 py-16 lg:py-24">
            <AnimatedSection className="flex items-end justify-between mb-10">
              <div>
                <p className="font-body text-2xs text-otw uppercase tracking-[0.3em] mb-4">Recap</p>
                <h2
                  className="font-display font-black uppercase text-white leading-none"
                  style={{ fontSize: 'clamp(2.5rem, 6vw, 6rem)', letterSpacing: '-0.03em' }}
                >
                  This Is What A<br />
                  <span className="text-otw">Real Party Looks Like.</span>
                </h2>
              </div>
              <a
                href="/offthewall/recap"
                className="hidden sm:inline-flex items-center font-body text-xs text-otw uppercase tracking-[0.15em] hover:text-otw-light transition-colors"
              >
                View All →
              </a>
            </AnimatedSection>

            <div className="grid grid-cols-2 lg:grid-cols-3 gap-1">
              {[
                '/images/offthewall/drake-vs-kanye/img-01.jpg',
                '/images/offthewall/drake-vs-kanye/img-04.jpg',
                '/images/offthewall/drake-vs-kanye/img-02.jpg',
                '/images/offthewall/drake-vs-kanye/img-07.jpg',
                '/images/offthewall/drake-vs-kanye/img-03.jpg',
                '/images/offthewall/drake-vs-kanye/img-05.jpg',
              ].map((src, i) => (
                <a key={i} href="/offthewall/recap" className="relative overflow-hidden group bg-zinc-900 block">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={src}
                    alt={`OffTheWall recap ${i + 1}`}
                    className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-105"
                    style={{ display: 'block', aspectRatio: '1/1' }}
                  />
                </a>
              ))}
            </div>

            <div className="mt-8 sm:hidden text-center">
              <a
                href="/offthewall/recap"
                className="font-body text-xs text-otw uppercase tracking-[0.15em] hover:text-otw-light transition-colors"
              >
                View All →
              </a>
            </div>
          </div>
          <div className="w-full h-px bg-white/10" />
        </section>

        {/* Join */}
        <section className="bg-black">
          <div className="container mx-auto px-6 py-16 lg:py-24">
            <AnimatedSection className="max-w-2xl mx-auto text-center">
              <p className="font-body text-2xs text-otw uppercase tracking-[0.3em] mb-6">Community</p>
              <h2
                className="font-display font-black uppercase text-white leading-none mb-8"
                style={{ fontSize: 'clamp(3rem, 7vw, 7rem)', letterSpacing: '-0.03em' }}
              >
                Don&apos;t Miss<br />
                <span className="text-otw">The Next Function.</span>
              </h2>
              <p className="font-body text-base text-white/50 leading-relaxed mb-10 max-w-lg mx-auto">
                Get first access to upcoming parties, exclusive drops and everything OffTheWall.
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
          </div>
        </section>

    </main>
  )
}
