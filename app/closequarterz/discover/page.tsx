import type { Metadata } from 'next'
import Link from 'next/link'

export const metadata: Metadata = {
  title: 'Discover',
  description: 'Browse independent talent by genre on Close Quarterz.',
}

const GENRES = [
  { label: 'R&B', count: 2 },
  { label: 'Hip-Hop', count: 1 },
  { label: 'Afrobeats', count: 1 },
  { label: 'Rock', count: 1 },
  { label: 'Soul', count: 0 },
  { label: 'Electronic', count: 0 },
  { label: 'Jazz', count: 0 },
  { label: 'Dancehall', count: 0 },
]

export default function DiscoverPage() {
  return (
    <main className="pt-16">
      <section className="max-w-7xl mx-auto px-4 pt-20 pb-8">
        <p className="font-body text-2xs uppercase tracking-[0.3em] text-cq mb-4">Close Quarterz</p>
        <h1 className="font-display text-5xl md:text-7xl font-black uppercase leading-none mb-4">
          Discover
        </h1>
        <p className="font-body text-base text-white/40 max-w-lg">
          Find your next favorite artist. Browse by genre or explore the full catalog.
        </p>
      </section>

      {/* Genre grid */}
      <section className="max-w-7xl mx-auto px-4 py-16">
        <p className="font-body text-2xs uppercase tracking-[0.2em] text-white/30 mb-8">Browse by genre</p>
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
          {GENRES.map(g => (
            <Link
              key={g.label}
              href={`/closequarterz/artists?genre=${encodeURIComponent(g.label)}`}
              className="border border-white/[0.08] hover:border-cq/40 p-8 group transition-colors"
            >
              <h3 className="font-display text-2xl font-black uppercase text-white/70 group-hover:text-cq transition-colors mb-2">
                {g.label}
              </h3>
              {g.count > 0 && (
                <p className="font-body text-xs text-white/25">{g.count} artist{g.count !== 1 ? 's' : ''}</p>
              )}
            </Link>
          ))}
        </div>
      </section>

      {/* All artists CTA */}
      <section className="max-w-7xl mx-auto px-4 pb-24">
        <div className="border-t border-white/[0.06] pt-12 flex items-center justify-between">
          <p className="font-body text-sm text-white/40">Looking for something specific?</p>
          <Link href="/closequarterz/artists" className="font-body text-sm uppercase tracking-[0.15em] text-cq hover:text-cq-light transition-colors">
            View all artists →
          </Link>
        </div>
      </section>
    </main>
  )
}
