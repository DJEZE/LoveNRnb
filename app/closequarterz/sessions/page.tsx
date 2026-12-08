import type { Metadata } from 'next'
import Link from 'next/link'

export const metadata: Metadata = {
  title: 'Live Sessions',
  description: 'Recorded artist performances from Close Quarterz. Intimate live sessions with independent artists.',
}

const SESSIONS = [
  { slug: 'drips-live-session', artist: 'DRIPS', genres: 'Rock / R&B', type: 'Live Session' },
  { slug: 'carro-live-session', artist: 'CARRO', genres: 'Afrobeats', type: 'Live Session' },
  { slug: 'aaron-page-session', artist: 'AARON PAGE', genres: 'R&B', type: 'Artist Session' },
]

export default function SessionsPage() {
  return (
    <main className="pt-16">
      <section className="max-w-7xl mx-auto px-4 pt-20 pb-8">
        <p className="font-body text-2xs uppercase tracking-[0.3em] text-cq mb-4">Close Quarterz</p>
        <h1 className="font-display text-5xl md:text-7xl font-black uppercase leading-none mb-4">
          Live Sessions
        </h1>
        <p className="font-body text-base text-white/40 max-w-lg">
          Recorded artist performances. Up close, uncut, intimate.
        </p>
      </section>

      <section className="max-w-7xl mx-auto px-4 py-16">
        {SESSIONS.length === 0 ? (
          <div className="border border-white/[0.06] p-20 text-center">
            <p className="font-body text-sm text-white/30 uppercase tracking-[0.2em]">Sessions coming soon</p>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
            {SESSIONS.map(s => (
              <Link key={s.slug} href={`/closequarterz/sessions/${s.slug}`} className="group block">
                <div className="aspect-video bg-white/[0.03] border border-white/[0.06] relative mb-4 overflow-hidden">
                  <div className="absolute inset-0 flex items-center justify-center">
                    <div className="w-12 h-12 rounded-full border border-cq/30 flex items-center justify-center group-hover:border-cq group-hover:bg-cq/10 transition-all duration-300">
                      <svg className="w-4 h-4 text-cq ml-0.5" fill="currentColor" viewBox="0 0 24 24">
                        <path d="M8 5v14l11-7z" />
                      </svg>
                    </div>
                  </div>
                  <div className="absolute top-3 left-3">
                    <span className="font-body text-2xs uppercase tracking-[0.15em] text-cq bg-black/60 px-2 py-1">{s.type}</span>
                  </div>
                </div>
                <p className="font-body text-2xs uppercase tracking-[0.2em] text-cq mb-1">{s.genres}</p>
                <h3 className="font-display text-2xl font-black uppercase group-hover:text-cq transition-colors">{s.artist}</h3>
              </Link>
            ))}
          </div>
        )}
      </section>
    </main>
  )
}
