import type { Metadata } from 'next'
import Image from 'next/image'
import { Navigation } from '@/components/Navigation'
import { Footer } from '@/components/Footer'
import { DeferredEmailCapture } from '@/components/sections/DeferredEmailCapture'
import { AnimatedSection } from '@/components/ui/AnimatedSection'
import { Accented } from '@/components/BrandLines'
import { blockById, loadWebBrandDoc } from '@/lib/brand-doc'

export const revalidate = 60

const GALLERY = [
  { src: '/images/fest-jacquees-jump.jpg', alt: 'Jacquees performing at LoveNRnB Fest 2026' },
  { src: '/images/fest-jacquees-stage2.jpg', alt: 'Jacquees on stage at LoveNRnB Fest 2026' },
  { src: '/images/fest-jacquees-stage.jpg', alt: 'Jacquees on stage at LoveNRnB Fest 2026' },
  { src: '/images/fest-kaash-crowd.jpg', alt: 'Kaash Paige in the crowd' },
  { src: '/images/fest-sunnyside-carro.jpg', alt: 'Sunnyside & Carro performing' },
  { src: '/images/fest-fans-selfie.jpg', alt: 'Fans at LoveNRnB Fest 2026' },
  { src: '/images/elmusico-fest.jpg', alt: 'elMusico Tequila Blanco at LoveNRnB Fest 2026' },
  { src: '/images/hero-concert.jpg', alt: 'LoveNRnB Fest 2026 crowd' },
]

export const metadata: Metadata = {
  title: { absolute: 'LoveNRnB Fest — Houston R&B Festival' },
  description: 'LoveNRnB Fest is the flagship annual R&B festival experience in Houston, TX. 1,000+ attendees, 1M+ social media views, and performances from Jacquees, Kaash Paige, and more.',
}

const FEST_2026_PERFORMERS = [
  { name: 'Jacquees', role: 'Headliner' },
  { name: 'Kaash Paige', role: 'Featured Artist' },
  { name: 'Aaron Page', role: 'Live Performance' },
  { name: 'Bōlají', role: 'Live Performance' },
  { name: 'Shelby Ruger', role: 'Live Performance' },
  { name: 'K2icyy', role: 'Live Performance' },
  { name: 'SAMKNIGHT', role: 'Live Performance' },
  { name: 'Sunnyside & Carro', role: 'Live Performance' },
]

const METRICS = [
  { value: '1,000+', label: 'Attendees' },
  { value: '1M+', label: 'Social Media Views' },
  { value: '8+', label: 'Performers' },
]

export default async function FestPage() {
  // Text and photos come from the admin-editable BrandContent (falls back to the built-in copy).
  const doc = await loadWebBrandDoc('fest')
  const recap = blockById(doc, 'recap')
  const artists = blockById(doc, 'artists')
  const next = blockById(doc, 'next')
  const metrics = recap?.metrics?.length ? recap.metrics : METRICS
  const gallery = recap?.images?.length ? recap.images.map((i) => ({ src: i.src, alt: i.alt ?? 'LoveNRnB Fest 2026' })) : GALLERY
  const performers = artists?.items?.length ? artists.items.map((i) => ({ name: i.label, role: i.value ?? '' })) : FEST_2026_PERFORMERS
  return (
    <>
      <Navigation />
      <main className="bg-black min-h-screen pt-20">

        {/* Hero */}
        <section
          className="relative overflow-hidden"
          style={{
            background: `radial-gradient(ellipse 80% 60% at 50% 40%, rgba(204,0,0,0.14) 0%, rgba(140,0,0,0.05) 50%, transparent 70%), #000`,
          }}
        >
          <div className="container mx-auto px-6 py-20 lg:py-28">
            <AnimatedSection>
              <p className="font-body text-2xs text-gold uppercase tracking-[0.3em] mb-5">LoveNRnB Fest</p>
              <h1
                className="font-display font-black uppercase text-white leading-none mb-6"
                style={{ fontSize: 'clamp(4rem, 11vw, 11rem)', letterSpacing: '-0.03em' }}
              >
                <Accented text={doc.headline} accent={doc.headlineAccent} accentClass="text-gold" />
              </h1>
              <p className="font-body text-base lg:text-lg text-white/50 max-w-xl leading-relaxed">
                {doc.intro}
              </p>
            </AnimatedSection>
          </div>
          <div className="w-full h-px bg-white/10" />
        </section>

        {/* 2026 Recap */}
        <section className="bg-black">
          <div className="container mx-auto px-6 py-16 lg:py-24">
            <AnimatedSection className="mb-12">
              <div className="inline-flex items-center gap-2 border border-white/10 px-4 py-2 mb-8">
                <span className="font-body text-2xs text-white/40 uppercase tracking-[0.25em]">{recap?.badge ?? 'November 21, 2026 · Rich’s Houston'}</span>
              </div>
              <p className="font-body text-2xs text-gold uppercase tracking-[0.3em] mb-4">{recap?.kicker ?? '2026 Recap'}</p>
              <h2
                className="font-display font-black uppercase text-white leading-none"
                style={{ fontSize: 'clamp(3rem, 7vw, 7rem)', letterSpacing: '-0.03em' }}
              >
                <Accented text={recap?.title ?? 'Houston, Y’all'} accent={recap?.titleAccent ?? (recap ? undefined : 'Showed Out.')} accentClass="text-gold" />
              </h2>
            </AnimatedSection>

            <div className="w-full h-px bg-white/10 mb-12" />

            {/* Metrics */}
            <div className="grid grid-cols-3 gap-px bg-white/10 mb-16">
              {metrics.map(({ value, label }) => (
                <div key={label} className="min-w-0 bg-black px-2 sm:px-8 py-10 text-center">
                  <p
                    className="font-display font-black uppercase text-gold leading-none mb-2"
                    style={{ fontSize: 'clamp(2.5rem, 6vw, 6rem)', letterSpacing: '-0.03em' }}
                  >
                    {value}
                  </p>
                  <p className="font-body text-[10px] sm:text-xs text-white/40 uppercase tracking-[0.08em] sm:tracking-[0.2em]">{label}</p>
                </div>
              ))}
            </div>

            {/* Photo Gallery */}
            <div className="grid grid-cols-2 lg:grid-cols-3 gap-1 mb-16">
              {gallery.map(({ src, alt }) => (
                <div key={src} className="relative aspect-square overflow-hidden bg-surface">
                  <Image
                    src={src}
                    alt={alt}
                    fill
                    sizes="(max-width: 1024px) 50vw, 33vw"
                    className="object-cover object-center hover:scale-105 transition-transform duration-700"
                  />
                </div>
              ))}
            </div>

          </div>
          <div className="w-full h-px bg-white/10" />
        </section>

        {/* Performers */}
        <section className="bg-black">
          <div className="container mx-auto px-6 py-16 lg:py-24">
            <AnimatedSection className="mb-12">
              <p className="font-body text-2xs text-gold uppercase tracking-[0.3em] mb-4">{artists?.kicker ?? '2026 Lineup'}</p>
              <h2
                className="font-display font-black uppercase text-white leading-none"
                style={{ fontSize: 'clamp(3rem, 6vw, 6rem)', letterSpacing: '-0.03em' }}
              >
                {artists?.title ?? 'The Artists'}
              </h2>
            </AnimatedSection>

            <div className="border-t border-white/10">
              {performers.map(({ name, role }) => (
                <div
                  key={name}
                  className="flex items-center justify-between py-5 border-b border-white/10 group"
                >
                  <p
                    className="font-display font-black uppercase text-white group-hover:text-gold transition-colors duration-150 leading-none"
                    style={{ fontSize: 'clamp(1.5rem, 3.5vw, 3.5rem)', letterSpacing: '-0.02em' }}
                  >
                    {name}
                  </p>
                  <p className="font-body text-xs text-white/30 uppercase tracking-[0.2em] text-right ml-4 flex-shrink-0">
                    {role}
                  </p>
                </div>
              ))}
            </div>
          </div>
          <div className="w-full h-px bg-white/10" />
        </section>

        {/* Future Festivals CTA */}
        <section className="bg-black">
          <div className="container mx-auto px-6 py-16 lg:py-24">
            <AnimatedSection className="max-w-3xl mx-auto text-center">
              <p className="font-body text-2xs text-gold uppercase tracking-[0.3em] mb-6">{next?.kicker ?? 'What’s Next'}</p>
              <h2
                className="font-display font-black uppercase text-white leading-none mb-8"
                style={{ fontSize: 'clamp(3rem, 7vw, 7rem)', letterSpacing: '-0.03em' }}
              >
                <Accented text={next?.title ?? 'Fest'} accent={next?.titleAccent ?? (next ? undefined : '2027.')} accentClass="text-gold" />
              </h2>
              <p className="font-body text-base text-white/50 leading-relaxed mb-10 max-w-lg mx-auto">
                {next?.paragraphs?.[0] ?? 'LoveNRnB Fest returns to Houston in 2027. Be the first to know when tickets drop, the lineup drops, and everything in between.'}
              </p>
              <a
                href="https://laylo.com/lovenrnb_/X16P9f"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center justify-center h-12 px-10 font-body text-xs font-semibold uppercase tracking-[0.15em] text-white bg-gold hover:bg-gold-light transition-colors duration-200"
              >
                Get Notified
              </a>
            </AnimatedSection>
          </div>
        </section>

        <DeferredEmailCapture />
      </main>
      <Footer />
    </>
  )
}
