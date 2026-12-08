import type { Metadata } from 'next'
import Link from 'next/link'

export const metadata: Metadata = {
  title: 'About',
  description: 'Up close. Unfiltered. Unforgettable. An in-person music experience blending live artists and DJs in Houston.',
}

export default function AboutPage() {
  return (
    <main className="pt-16">
      <section className="max-w-4xl mx-auto px-4 pt-20 pb-32">
        <p className="font-body text-2xs uppercase tracking-[0.3em] text-cq mb-8">The Mission</p>

        <h1 className="font-display text-5xl md:text-7xl font-black uppercase leading-none mb-6">
          Up Close.<br />Unfiltered.<br />Unforgettable.
        </h1>

        <p className="font-body text-base text-white/40 italic mb-16">
          Only a few will witness in person.
        </p>

        <div className="space-y-8 max-w-2xl">
          <p className="font-body text-lg text-white/70 leading-relaxed">
            Close Quarterz is an intimate, in-person music experience in Houston that blends live artists and DJs in the same room — up close, unfiltered, and unlike anything else.
          </p>
          <p className="font-body text-base text-white/50 leading-relaxed">
            No festival crowds. No massive venues. Just a carefully curated room of people who actually care about the music, witnessing something they won&apos;t be able to fully explain to the people who weren&apos;t there.
          </p>
          <p className="font-body text-base text-white/50 leading-relaxed">
            Close Quarterz is also how we discover and develop the next generation of talent before they hit the main stage at LoveNRnB Live, SXSW, or the festival.
          </p>
        </div>

        <div className="mt-16 pt-12 border-t border-white/[0.06]">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-10">
            {[
              { label: 'Location', value: 'Houston, TX' },
              { label: 'Format', value: 'Artist + DJ sessions' },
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
