import type { Metadata } from 'next'
import Link from 'next/link'

export const metadata: Metadata = {
  title: 'Artists',
  description: 'Independent artists and DJs featured on Close Quarterz.',
}

const ARTISTS = [
  { slug: 'drips', name: 'DRIPS', genres: ['Rock', 'R&B'], city: null },
  { slug: 'carro', name: 'CARRO', genres: ['Afrobeats'], city: null },
  { slug: 'dj-foto', name: 'DJ FOTO', genres: ['R&B', 'Hip-Hop'], city: null },
  { slug: 'aaron-page', name: 'AARON PAGE', genres: ['R&B'], city: null },
]

export default function ArtistsPage() {
  return (
    <main className="pt-16">
      <section className="max-w-7xl mx-auto px-4 pt-20 pb-8">
        <p className="font-body text-2xs uppercase tracking-[0.3em] text-cq mb-4">Close Quarterz</p>
        <h1 className="font-display text-5xl md:text-7xl font-black uppercase leading-none mb-4">
          Artists
        </h1>
        <p className="font-body text-base text-white/40 max-w-lg">
          The talent. Up close.
        </p>
      </section>

      <section className="max-w-7xl mx-auto px-4 py-16">
        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4">
          {ARTISTS.map(a => (
            <Link key={a.slug} href={`/closequarterz/artists/${a.slug}`} className="group block border border-white/[0.06] hover:border-cq/30 p-6 transition-colors">
              {/* Avatar placeholder */}
              <div className="aspect-square bg-white/[0.03] mb-5 flex items-center justify-center">
                <span className="font-display text-3xl font-black text-white/10 group-hover:text-cq/20 transition-colors">
                  {a.name.charAt(0)}
                </span>
              </div>
              <h3 className="font-display text-lg font-black uppercase group-hover:text-cq transition-colors mb-1">{a.name}</h3>
              <p className="font-body text-xs text-white/35 uppercase tracking-[0.12em]">{a.genres.join(' · ')}</p>
              {a.city && <p className="font-body text-xs text-white/20 mt-1">{a.city}</p>}
            </Link>
          ))}
        </div>
      </section>
    </main>
  )
}
