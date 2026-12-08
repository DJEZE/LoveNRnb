import type { Metadata } from 'next'
import Link from 'next/link'

export const metadata: Metadata = {
  title: 'Close Quarterz — Music. Up Close.',
  description: 'An intimate platform for artists, DJs and the culture. Live sessions, DJ sets, and music discovery by LoveNRnB.',
}

const FEATURED_SESSIONS = [
  { slug: 'drips-live-session', artist: 'DRIPS', genres: 'Rock / R&B', type: 'Live Session', thumb: null },
  { slug: 'carro-live-session', artist: 'CARRO', genres: 'Afrobeats', type: 'Live Session', thumb: null },
  { slug: 'dj-foto-set', artist: 'DJ FOTO', genres: 'R&B / Hip-Hop', type: 'DJ Set', thumb: null },
  { slug: 'aaron-page-session', artist: 'AARON PAGE', genres: 'R&B', type: 'Artist Session', thumb: null },
]

function SessionCard({ session }: { session: typeof FEATURED_SESSIONS[0] }) {
  return (
    <Link href={`/closequarterz/sessions/${session.slug}`} className="group block">
      {/* Thumbnail */}
      <div
        className="aspect-video bg-white/[0.04] border border-white/[0.06] relative overflow-hidden mb-4"
        style={{ background: 'linear-gradient(135deg, #111 0%, #0d0d0d 100%)' }}
      >
        {/* Play button */}
        <div className="absolute inset-0 flex items-center justify-center">
          <div className="w-12 h-12 rounded-full border border-cq/40 flex items-center justify-center group-hover:border-cq group-hover:bg-cq/10 transition-all duration-300">
            <svg className="w-4 h-4 text-cq ml-0.5" fill="currentColor" viewBox="0 0 24 24">
              <path d="M8 5v14l11-7z" />
            </svg>
          </div>
        </div>
        {/* Type badge */}
        <div className="absolute top-3 left-3">
          <span className="font-body text-2xs uppercase tracking-[0.15em] text-cq bg-black/60 px-2 py-1">
            {session.type}
          </span>
        </div>
      </div>

      <p className="font-body text-2xs uppercase tracking-[0.2em] text-cq mb-1">{session.genres}</p>
      <h3 className="font-display text-xl font-black uppercase tracking-wide text-white group-hover:text-cq transition-colors">
        {session.artist}
      </h3>
    </Link>
  )
}

export default function CloseQuarterzHome() {
  return (
    <main className="pt-16">

      {/* Hero */}
      <section className="relative min-h-[90vh] flex flex-col items-center justify-center text-center px-4"
        style={{ background: 'radial-gradient(ellipse 70% 50% at 50% 60%, rgba(200,168,75,0.07) 0%, transparent 70%)' }}
      >
        {/* Eyebrow */}
        <p className="font-body text-2xs uppercase tracking-[0.4em] text-cq mb-8">
          Live From Close Quarterz
        </p>

        {/* Wordmark */}
        <h1 className="font-display font-black uppercase leading-none mb-8" style={{ fontSize: 'clamp(3.5rem, 10vw, 10rem)', letterSpacing: '-0.02em' }}>
          <span className="text-white">Close</span>
          <span className="text-cq">Quarterz</span>
          <span className="text-white">.</span>
        </h1>

        {/* Tagline */}
        <p className="font-body text-lg md:text-xl text-white/60 mb-4 max-w-md leading-relaxed">
          Music. Up Close.
        </p>
        <p className="font-body text-sm text-white/35 mb-12 max-w-sm leading-relaxed">
          An intimate platform for artists, DJs and the culture.
        </p>

        {/* CTA */}
        <Link
          href="/closequarterz/sessions"
          className="inline-flex items-center gap-3 font-body text-sm uppercase tracking-[0.2em] text-black bg-cq hover:bg-cq-light px-10 h-12 transition-colors"
        >
          Explore Sessions
          <svg className="w-3 h-3" fill="currentColor" viewBox="0 0 24 24">
            <path d="M8 5v14l11-7z" />
          </svg>
        </Link>

        {/* Scroll indicator */}
        <div className="absolute bottom-10 left-1/2 -translate-x-1/2 flex flex-col items-center gap-2">
          <div className="w-px h-10 bg-gradient-to-b from-transparent to-cq/40" />
        </div>
      </section>

      {/* Latest Sessions */}
      <section className="max-w-7xl mx-auto px-4 py-24">
        <div className="flex items-end justify-between mb-12">
          <div>
            <p className="font-body text-2xs uppercase tracking-[0.3em] text-cq mb-3">Latest</p>
            <h2 className="font-display text-4xl md:text-5xl font-black uppercase">Sessions</h2>
          </div>
          <Link href="/closequarterz/sessions" className="font-body text-xs uppercase tracking-[0.15em] text-white/40 hover:text-cq transition-colors">
            View all →
          </Link>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
          {FEATURED_SESSIONS.map(s => <SessionCard key={s.slug} session={s} />)}
        </div>
      </section>

      {/* Divider line */}
      <div className="max-w-7xl mx-auto px-4">
        <div className="h-px bg-white/[0.06]" />
      </div>

      {/* Discover CTA */}
      <section className="max-w-7xl mx-auto px-4 py-24 grid grid-cols-1 md:grid-cols-2 gap-16 items-center">
        <div>
          <p className="font-body text-2xs uppercase tracking-[0.3em] text-cq mb-4">Artist Discovery</p>
          <h2 className="font-display text-4xl md:text-6xl font-black uppercase leading-none mb-6">
            Your next<br />favorite<br />artist.
          </h2>
          <p className="font-body text-base text-white/50 leading-relaxed mb-8 max-w-sm">
            Discover independent talent and experience music differently. Close Quarterz is where the culture finds its next chapter.
          </p>
          <div className="flex flex-col sm:flex-row gap-4">
            <Link
              href="/closequarterz/discover"
              className="inline-flex items-center justify-center h-12 px-8 font-body text-sm uppercase tracking-[0.15em] text-black bg-cq hover:bg-cq-light transition-colors"
            >
              Discover Artists
            </Link>
            <Link
              href="/closequarterz/submit"
              className="inline-flex items-center justify-center h-12 px-8 font-body text-sm uppercase tracking-[0.15em] text-white border border-white/20 hover:border-cq/40 hover:text-cq transition-colors"
            >
              Submit Your Music
            </Link>
          </div>
        </div>

        {/* Genre grid */}
        <div className="grid grid-cols-2 gap-3">
          {['R&B', 'Hip-Hop', 'Afrobeats', 'Soul', 'Electronic', 'Jazz'].map(genre => (
            <Link
              key={genre}
              href={`/closequarterz/discover?genre=${encodeURIComponent(genre)}`}
              className="border border-white/[0.08] hover:border-cq/40 p-6 group transition-colors"
            >
              <span className="font-display text-lg font-black uppercase text-white/60 group-hover:text-cq transition-colors">
                {genre}
              </span>
            </Link>
          ))}
        </div>
      </section>

      {/* Property badge */}
      <section className="border-t border-white/[0.06] py-12 text-center">
        <p className="font-body text-xs uppercase tracking-[0.3em] text-white/20">
          A{' '}
          <Link href="/" className="text-white/30 hover:text-white/50 transition-colors">LoveNRnB</Link>
          {' '}property
        </p>
      </section>

    </main>
  )
}
