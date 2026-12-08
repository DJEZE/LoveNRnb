import type { Metadata } from 'next'
import Link from 'next/link'

export const metadata: Metadata = {
  title: 'About',
  description: 'The Close Quarterz mission — an intimate music platform for artists, DJs and the culture.',
}

export default function AboutPage() {
  return (
    <main className="pt-16">
      <section className="max-w-4xl mx-auto px-4 pt-20 pb-32">
        <p className="font-body text-2xs uppercase tracking-[0.3em] text-cq mb-8">The Mission</p>

        <h1 className="font-display text-5xl md:text-7xl font-black uppercase leading-none mb-16">
          Music.<br />Up Close.
        </h1>

        <div className="space-y-8 max-w-2xl">
          <p className="font-body text-lg text-white/70 leading-relaxed">
            Close Quarterz is an intimate digital music platform built for the artists, DJs and communities that don&apos;t always make the main stage — but deserve one.
          </p>
          <p className="font-body text-base text-white/50 leading-relaxed">
            We record live sessions, DJ sets and artist showcases in stripped-back settings that put the talent at the center. No crowd noise. No production smoke. Just music, up close.
          </p>
          <p className="font-body text-base text-white/50 leading-relaxed">
            Our content lives on YouTube and here on the platform, available to everyone. We believe the best music discovery happens when you remove the barriers and let the art speak.
          </p>
          <p className="font-body text-base text-white/50 leading-relaxed">
            Close Quarterz is also an artist pipeline. The talent we feature here becomes the talent on stage at LoveNRnB Live, SXSW, and the festival. If your music is built for the culture, we want to know about it.
          </p>
        </div>

        <div className="mt-16 pt-12 border-t border-white/[0.06]">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-10">
            {[
              { label: 'Platform', value: 'Digital-first' },
              { label: 'Format', value: 'Live sessions + DJ sets' },
              { label: 'Parent', value: 'LoveNRnB' },
            ].map(({ label, value }) => (
              <div key={label}>
                <p className="font-body text-2xs uppercase tracking-[0.2em] text-white/25 mb-2">{label}</p>
                <p className="font-display text-xl font-black uppercase text-cq">{value}</p>
              </div>
            ))}
          </div>
        </div>

        <div className="mt-16 flex flex-col sm:flex-row gap-4">
          <Link
            href="/closequarterz/sessions"
            className="inline-flex items-center justify-center h-12 px-8 font-body text-sm uppercase tracking-[0.15em] text-black bg-cq hover:bg-cq-light transition-colors"
          >
            Watch Sessions
          </Link>
          <Link
            href="/closequarterz/partnerships"
            className="inline-flex items-center justify-center h-12 px-8 font-body text-sm uppercase tracking-[0.15em] text-white border border-white/20 hover:border-cq/40 hover:text-cq transition-colors"
          >
            Partner With Us
          </Link>
        </div>
      </section>
    </main>
  )
}
