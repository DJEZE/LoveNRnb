import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'

const ARTISTS: Record<string, { name: string; genres: string[]; bio: string; city?: string }> = {
  'drips': { name: 'DRIPS', genres: ['Rock', 'R&B'], bio: 'Artist featured on Close Quarterz.', city: undefined },
  'carro': { name: 'CARRO', genres: ['Afrobeats'], bio: 'Artist featured on Close Quarterz.', city: undefined },
  'dj-foto': { name: 'DJ FOTO', genres: ['R&B', 'Hip-Hop'], bio: 'Artist featured on Close Quarterz.', city: undefined },
  'aaron-page': { name: 'AARON PAGE', genres: ['R&B'], bio: 'Artist featured on Close Quarterz.', city: undefined },
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params
  const artist = ARTISTS[slug]
  if (!artist) return {}
  return { title: artist.name }
}

export default async function ArtistPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params
  const artist = ARTISTS[slug]
  if (!artist) notFound()

  return (
    <main className="pt-16">
      <section className="max-w-7xl mx-auto px-4 pt-20 pb-16">
        <Link href="/closequarterz/artists" className="font-body text-xs uppercase tracking-[0.15em] text-white/30 hover:text-cq transition-colors mb-10 inline-block">
          ← All Artists
        </Link>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-16 items-start">
          {/* Photo placeholder */}
          <div className="aspect-square bg-white/[0.03] border border-white/[0.06] flex items-center justify-center">
            <span className="font-display text-8xl font-black text-white/10">{artist.name.charAt(0)}</span>
          </div>

          <div className="pt-4">
            <p className="font-body text-2xs uppercase tracking-[0.3em] text-cq mb-4">
              {artist.genres.join(' · ')}
            </p>
            <h1 className="font-display text-5xl md:text-7xl font-black uppercase leading-none mb-6">{artist.name}</h1>
            {artist.city && <p className="font-body text-sm text-white/30 mb-6">{artist.city}</p>}
            <p className="font-body text-base text-white/50 leading-relaxed mb-10">{artist.bio}</p>

            <Link
              href="/closequarterz/sessions"
              className="inline-flex items-center gap-2 font-body text-sm uppercase tracking-[0.15em] text-black bg-cq hover:bg-cq-light px-8 h-11 transition-colors"
            >
              Watch Sessions
            </Link>
          </div>
        </div>
      </section>
    </main>
  )
}
