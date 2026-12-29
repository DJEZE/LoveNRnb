import type { Metadata } from 'next'
import Image from 'next/image'
import { Navigation } from '@/components/Navigation'
import { Footer } from '@/components/Footer'
import { EmailCapture } from '@/components/sections/EmailCapture'
import { AnimatedSection } from '@/components/ui/AnimatedSection'
import { Accented, Lines } from '@/components/BrandLines'
import { blockById, loadWebBrandDoc } from '@/lib/brand-doc'
import { loadLiveMarkets } from '@/lib/live-markets'

export const revalidate = 60

export const metadata: Metadata = {
  title: { absolute: 'LoveNRnB Live — Touring Concert Experience' },
  description: 'LoveNRnB Live is a traveling R&B concert and party experience coming to cities across the country. Plus, an official SXSW 2027 Music Showcase.',
}

const FORMAT = [
  { step: '01', label: 'DJ Sets', description: 'High energy DJ performances setting the tone before artists hit the stage.' },
  { step: '02', label: 'Live Performance', description: 'Intimate live artist performances in a concert-party format unlike any other.' },
  { step: '03', label: 'Nightlife', description: 'The party continues. R&B, good people, and unforgettable moments.' },
]

export default async function LivePage() {
  const markets = await loadLiveMarkets()
  // Text comes from the admin-editable BrandContent (falls back to the built-in copy).
  const doc = await loadWebBrandDoc('live')
  const what = blockById(doc, 'what')
  const format = blockById(doc, 'format')
  const sxsw = blockById(doc, 'sxsw')
  const formatItems = (format?.items ?? []).map((it, i) => {
    const m = /^(\d+)\s+(.*)$/.exec(it.label)
    return { step: m ? m[1]! : String(i + 1).padStart(2, '0'), label: m ? m[2]! : it.label, description: it.sub ?? '' }
  })
  const marketsText = markets.length > 0 ? `${markets.map((m) => `${m.city}, ${m.dateLabel.replace(/, \d{4}$/, '')}`).join('. ')}. ` : ''
  const whatParagraphs = (what?.paragraphs ?? []).map((p, i, all) => (i === all.length - 1 ? p.replace('More cities to be announced.', `${marketsText}More cities to be announced.`) : p))
  const shortDate = (m: { dateLabel: string }) => m.dateLabel.replace(/, \d{4}$/, '')
  const nextMarket = markets[0]
  return (
    <>
      <Navigation />
      <main className="bg-black min-h-screen pt-20">

        {/* Hero */}
        <section className="relative overflow-hidden min-h-[60vh] flex flex-col justify-end">
          <div className="absolute inset-0">
            <Image
              src={doc.heroImage ?? '/images/hero-concert.jpg'}
              alt={doc.heroAlt ?? 'LoveNRnB Live'}
              fill
              className="object-cover object-center opacity-40"
              priority
            />
            <div className="absolute inset-0" style={{ background: 'linear-gradient(to bottom, rgba(0,0,0,0.6) 0%, rgba(0,0,0,0.3) 40%, rgba(0,0,0,0.85) 100%)' }} />
          </div>
          <div className="relative z-10 container mx-auto px-6 py-20 lg:py-28">
            <AnimatedSection>
              <p className="font-body text-2xs text-gold uppercase tracking-[0.3em] mb-5">LoveNRnB Live</p>
              <h1
                className="font-display font-black uppercase text-white leading-none mb-6"
                style={{ fontSize: 'clamp(4rem, 11vw, 11rem)', letterSpacing: '-0.03em' }}
              >
                <Accented text={doc.headline} accent={doc.headlineAccent} accentClass="text-gold" />
              </h1>
              <p className="font-body text-base lg:text-lg text-white/60 max-w-xl leading-relaxed">
                {doc.intro}
              </p>
            </AnimatedSection>
          </div>
          <div className="relative z-10 w-full h-px bg-white/10" />
        </section>

        {/* Announcement Banner */}
        <section className="bg-black border-b border-white/10">
          <div
            className="py-5"
            style={{ background: 'linear-gradient(90deg, rgba(204,0,0,0.12) 0%, rgba(204,0,0,0.06) 50%, rgba(204,0,0,0.12) 100%)' }}
          >
            <div className="container mx-auto px-6 flex flex-col sm:flex-row items-center justify-between gap-4">
              <div className="flex flex-wrap items-center gap-3 sm:gap-4">
                <div className="inline-flex items-center gap-2 border border-gold/40 px-3 py-1.5 flex-shrink-0">
                  <span className="w-1.5 h-1.5 rounded-full bg-gold animate-pulse flex-shrink-0" />
                  <span className="font-body text-2xs text-gold uppercase tracking-[0.2em]">Just Announced</span>
                </div>
                {markets.map((m, i) => (
                  <p key={m.href} className={`font-body text-sm text-white/70${i > 0 ? ' hidden sm:block' : ''}`}>
                    <span className="font-semibold text-white">{m.city}</span>
                    <span className="text-white/40 mx-2">·</span>
                    {m.dateLabel}
                  </p>
                ))}
              </div>
              <a
                href={nextMarket?.href ?? '/live'}
                className="inline-flex items-center justify-center h-9 px-6 font-body text-xs font-semibold uppercase tracking-[0.15em] text-white bg-gold hover:bg-gold-light transition-colors duration-200 flex-shrink-0"
              >
                {nextMarket?.cta ?? 'Get Early Access'}
              </a>
            </div>
          </div>
        </section>

        {/* What is LoveNRnB Live */}
        <section className="bg-black">
          <div className="container mx-auto px-6 py-16 lg:py-24">
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-12 lg:gap-20">
              <AnimatedSection delay={0.1}>
                <p className="font-body text-2xs text-gold uppercase tracking-[0.3em] mb-6">{what?.kicker ?? 'What It Is'}</p>
                <div className="space-y-5 font-body text-base lg:text-lg text-white/55 leading-relaxed">
                  {whatParagraphs.map((p, i) => <p key={i}>{p}</p>)}
                </div>
              </AnimatedSection>

              <AnimatedSection delay={0.2}>
                <p className="font-body text-2xs text-gold uppercase tracking-[0.3em] mb-6">{format?.kicker ?? 'The Format'}</p>
                <div className="space-y-0 border-t border-white/10">
                  {(formatItems.length > 0 ? formatItems : FORMAT).map(({ step, label, description }) => (
                    <div key={step} className="py-6 border-b border-white/10">
                      <div className="flex items-start gap-5">
                        <p className="font-body text-2xs text-gold uppercase tracking-[0.2em] mt-1 flex-shrink-0 w-7">{step}</p>
                        <div>
                          <p
                            className="font-display font-black uppercase text-white leading-none mb-2"
                            style={{ fontSize: 'clamp(1.3rem, 2.5vw, 2.2rem)', letterSpacing: '-0.02em' }}
                          >
                            {label}
                          </p>
                          <p className="font-body text-sm text-white/40 leading-relaxed">{description}</p>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </AnimatedSection>
            </div>
          </div>
          <div className="w-full h-px bg-white/10" />
        </section>

        {/* 2027 Markets */}
        <section className="bg-black">
          <div className="container mx-auto px-6 py-16 lg:py-24">
            <AnimatedSection className="mb-12">
              <p className="font-body text-2xs text-gold uppercase tracking-[0.3em] mb-4">2027 Tour</p>
              <h2
                className="font-display font-black uppercase text-white leading-none"
                style={{ fontSize: 'clamp(3rem, 7vw, 7rem)', letterSpacing: '-0.03em' }}
              >
                Hitting the<br /><span className="text-gold">Road.</span>
              </h2>
            </AnimatedSection>

            <div className="w-full h-px bg-white/10 mb-0" />
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-px bg-white/10">
              {markets.map(({ city, state, dateLabel: status, href, description, cta }) => (
                <div key={href} className="bg-black p-10 lg:p-12 border border-gold/30 relative">
                  <div className="inline-flex items-center gap-2 border border-gold/40 px-3 py-1.5 mb-5">
                    <span className="w-1.5 h-1.5 rounded-full bg-gold animate-pulse flex-shrink-0" />
                    <span className="font-body text-2xs text-gold uppercase tracking-[0.2em]">Just Announced</span>
                  </div>
                  <p className="font-body text-2xs text-white/25 uppercase tracking-[0.2em] mb-3">{state} · {status}</p>
                  <h3
                    className="font-display font-black uppercase text-white leading-none mb-5"
                    style={{ fontSize: 'clamp(2.5rem, 4vw, 4rem)', letterSpacing: '-0.02em' }}
                  >
                    {city}
                  </h3>
                  <p className="font-body text-sm text-white/45 leading-relaxed mb-6">{description}</p>
                  <a
                    href={href}
                    className="inline-flex items-center justify-center h-10 px-6 font-body text-xs font-semibold uppercase tracking-[0.15em] text-white bg-gold hover:bg-gold-light transition-colors duration-200"
                  >
                    {cta}
                  </a>
                </div>
              ))}
            </div>
            <div className="border border-t-0 border-white/10 p-8 lg:p-10 text-center">
              <p className="font-body text-xs text-white/30 uppercase tracking-[0.2em]">
                Venues and special guests to be announced · Be the first to know
              </p>
            </div>
          </div>
          <div className="w-full h-px bg-white/10" />
        </section>

        {/* SXSW 2027 */}
        <section className="bg-black">
          <div className="container mx-auto px-6 py-16 lg:py-24">
            <AnimatedSection>
              <div className="border border-white/10 p-10 lg:p-16"
                style={{ background: 'radial-gradient(ellipse 60% 50% at 50% 50%, rgba(204,0,0,0.06) 0%, transparent 70%)' }}
              >
                <div className="mb-8">
                  <Image
                    src={sxsw?.images?.[0]?.src ?? sxsw?.image?.src ?? '/images/sxsw-logo.png'}
                    alt={sxsw?.images?.[0]?.alt ?? 'SXSW'}
                    width={2000}
                    height={461}
                    className="w-auto h-10 lg:h-14 object-contain"
                  />
                </div>
                <div className="inline-flex items-center gap-2 border border-gold/40 px-4 py-2 mb-8">
                  <span className="w-1.5 h-1.5 rounded-full bg-gold flex-shrink-0" />
                  <span className="font-body text-2xs text-gold uppercase tracking-[0.25em]">{sxsw?.chips?.[0] ?? 'Official Music Showcase Presenter'}</span>
                </div>
                <p className="font-body text-2xs text-gold uppercase tracking-[0.3em] mb-4">{sxsw?.kicker ?? 'Austin, TX · March 2027'}</p>
                <h2
                  className="font-display font-black uppercase text-white leading-none mb-6"
                  style={{ fontSize: 'clamp(2.5rem, 6vw, 6rem)', letterSpacing: '-0.03em' }}
                >
                  <Lines text={sxsw?.title ?? 'LoveNRnB\nat SXSW 2027'} />
                </h2>
                <p className="font-body text-base text-white/50 leading-relaxed max-w-2xl mb-10">
                  {sxsw?.paragraphs?.[0] ?? 'LoveNRnB is officially headed to South by Southwest as an Official Music Showcase Presenter. A curated showcase of emerging R&B talent, fresh sounds, and artists shaping the future of the genre.'}
                </p>
                <div className="flex flex-col sm:flex-row gap-4">
                  <a
                    href="https://laylo.com/lovenrnb_/X16P9f"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center justify-center h-11 px-8 font-body text-xs font-semibold uppercase tracking-[0.15em] text-white bg-gold hover:bg-gold-light transition-colors duration-200"
                  >
                    Get Notified
                  </a>
                  <a
                    href="mailto:eze@lovenrnb.com"
                    className="inline-flex items-center justify-center h-11 px-8 font-body text-xs font-semibold uppercase tracking-[0.15em] text-white/60 border border-white/15 hover:border-white/40 hover:text-white transition-colors duration-200"
                  >
                    Partnership Inquiries
                  </a>
                </div>
              </div>
            </AnimatedSection>
          </div>
        </section>

        <EmailCapture />
      </main>
      <Footer />
    </>
  )
}
