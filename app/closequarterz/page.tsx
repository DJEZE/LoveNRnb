import type { Metadata } from 'next'
import Image from 'next/image'
import Link from 'next/link'
import { getTopVideos } from '@/lib/closequarterz/videos'

export const dynamic = 'force-dynamic'

// Static fallback until DB sync runs
const STATIC_VIDEOS = [
  { id: 's1', youtubeId: '_z1RATDQTcQ', title: null, thumbnailUrl: 'https://i.ytimg.com/vi/_z1RATDQTcQ/hqdefault.jpg', viewCount: null, artistName: null, genre: null, category: null },
  { id: 's2', youtubeId: 'C4YvwDt94v4', title: null, thumbnailUrl: 'https://i.ytimg.com/vi/C4YvwDt94v4/hqdefault.jpg', viewCount: null, artistName: null, genre: null, category: null },
  { id: 's3', youtubeId: 'oWMkukXqyug', title: null, thumbnailUrl: 'https://i.ytimg.com/vi/oWMkukXqyug/hqdefault.jpg', viewCount: null, artistName: null, genre: null, category: null },
  { id: 's4', youtubeId: 'gDYLjnbiB4A', title: null, thumbnailUrl: 'https://i.ytimg.com/vi/gDYLjnbiB4A/hqdefault.jpg', viewCount: null, artistName: null, genre: null, category: null },
]

export const metadata: Metadata = {
  title: 'Close Quarterz — Up Close. Unfiltered. Unforgettable.',
  description: 'An in-person music experience blending live artists and DJs in Houston. Only a few will witness in person. A LoveNRnB property.',
}

function fmtViews(n: number | null) {
  if (!n) return null
  if (n >= 1000) return `${(n / 1000).toFixed(1)}k views`
  return `${n} views`
}

function VideoCard({ video }: { video: { youtubeId: string; title: string | null; thumbnailUrl: string | null; viewCount: number | null; artistName: string | null; genre: string | null; category: string | null } }) {
  const categoryLabel = video.category === 'dj_session' ? 'DJ Session' : 'Artist Session'
  return (
    <a href={`https://youtube.com/watch?v=${video.youtubeId}`} target="_blank" rel="noopener noreferrer" className="group block">
      <div className="aspect-video relative overflow-hidden mb-4 bg-white/[0.03]">
        {video.thumbnailUrl ? (
          <img src={video.thumbnailUrl} alt={video.title ?? 'Close Quarterz session'} className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500" />
        ) : (
          <div className="w-full h-full flex items-center justify-center">
            <div className="w-12 h-12 rounded-full border border-cq/30 flex items-center justify-center group-hover:border-cq transition-colors">
              <svg className="w-4 h-4 text-cq ml-0.5" fill="currentColor" viewBox="0 0 24 24"><path d="M8 5v14l11-7z" /></svg>
            </div>
          </div>
        )}
        <div className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center">
          <div className="w-12 h-12 rounded-full bg-cq/90 flex items-center justify-center">
            <svg className="w-4 h-4 text-black ml-0.5" fill="currentColor" viewBox="0 0 24 24"><path d="M8 5v14l11-7z" /></svg>
          </div>
        </div>
        <div className="absolute top-3 left-3">
          <span className="font-body text-2xs uppercase tracking-[0.15em] text-cq bg-black/70 px-2 py-1">{categoryLabel}</span>
        </div>
      </div>
      {video.genre && <p className="font-body text-2xs uppercase tracking-[0.2em] text-cq mb-1">{video.genre}</p>}
      {(video.artistName ?? video.title) && (
        <h3 className="font-display text-xl font-black uppercase leading-tight group-hover:text-cq transition-colors mb-1 line-clamp-2">
          {video.artistName ?? video.title}
        </h3>
      )}
      {video.artistName && video.title && <p className="font-body text-xs text-white/30 truncate">{video.title}</p>}
      {fmtViews(video.viewCount) && <p className="font-body text-xs text-white/25 mt-1">{fmtViews(video.viewCount)}</p>}
    </a>
  )
}

export default async function CloseQuarterzHome() {
  let dbVideos: Awaited<ReturnType<typeof getTopVideos>> = []
  try { dbVideos = await getTopVideos(3) } catch { /* DB not yet migrated */ }
  const topVideos = dbVideos.length > 0 ? dbVideos : STATIC_VIDEOS.slice(0, 3)
  const hasVideos = true

  return (
    <main className="pt-16">

      {/* Hero */}
      <section className="relative min-h-[90vh] flex flex-col items-center justify-center text-center px-4"
        style={{ background: 'radial-gradient(ellipse 70% 50% at 50% 60%, rgba(200,168,75,0.07) 0%, transparent 70%)' }}
      >
        <p className="font-body text-2xs uppercase tracking-[0.4em] text-cq mb-8">Houston, TX</p>

        <div className="mb-10">
          <Image src="/images/cq-logo.png" alt="Close Quarterz" width={480} height={160} className="h-28 md:h-44 w-auto object-contain" />
        </div>

        <p className="font-body text-lg md:text-xl text-white/70 mb-4 max-w-lg leading-relaxed italic">
          Up close. Unfiltered. Unforgettable.
        </p>
        <p className="font-body text-sm text-white/40 mb-12 max-w-sm leading-relaxed text-center">
          An in-person music experience blending live artists and DJs in Houston.<br />
          Only a few will witness in person.
        </p>

        <Link
          href="/closequarterz/sessions"
          className="inline-flex items-center gap-3 font-body text-sm uppercase tracking-[0.2em] text-black bg-cq hover:bg-cq-light px-10 h-12 transition-colors"
        >
          Explore Sessions
          <svg className="w-3 h-3" fill="currentColor" viewBox="0 0 24 24"><path d="M8 5v14l11-7z" /></svg>
        </Link>

        <div className="absolute bottom-10 left-1/2 -translate-x-1/2">
          <div className="w-px h-10 bg-gradient-to-b from-transparent to-cq/40" />
        </div>
      </section>

      {/* Top Sessions */}
      {hasVideos && (
        <section className="max-w-7xl mx-auto px-4 py-24">
          <div className="flex items-end justify-between mb-12">
            <div>
              <p className="font-body text-2xs uppercase tracking-[0.3em] text-cq mb-3">Most Watched</p>
              <h2 className="font-display text-4xl md:text-5xl font-black uppercase">Top Sessions</h2>
            </div>
            <Link href="/closequarterz/sessions" className="font-body text-xs uppercase tracking-[0.15em] text-white/40 hover:text-cq transition-colors">
              View all →
            </Link>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
            {topVideos.map(v => <VideoCard key={v.id} video={v} />)}
          </div>
        </section>
      )}

      {/* Divider */}
      {hasVideos && (
        <div className="max-w-7xl mx-auto px-4">
          <div className="h-px bg-white/[0.06]" />
        </div>
      )}

      {/* Discover CTA */}
      <section className="max-w-7xl mx-auto px-4 py-24 grid grid-cols-1 md:grid-cols-2 gap-16 items-center">
        <div>
          <p className="font-body text-2xs uppercase tracking-[0.3em] text-cq mb-4">The Experience</p>
          <h2 className="font-display text-4xl md:text-6xl font-black uppercase leading-none mb-6">
            Your next<br />favorite<br />artist.
          </h2>
          <p className="font-body text-base text-white/50 leading-relaxed mb-8 max-w-sm">
            Discover independent talent and experience music differently. Close Quarterz is where the culture finds its next chapter.
          </p>
          <div className="flex flex-col sm:flex-row gap-4">
            <Link href="/closequarterz/sessions" className="inline-flex items-center justify-center h-12 px-8 font-body text-sm uppercase tracking-[0.15em] text-black bg-cq hover:bg-cq-light transition-colors">
              Artist Sessions
            </Link>
            <Link href="/closequarterz/dj-sets" className="inline-flex items-center justify-center h-12 px-8 font-body text-sm uppercase tracking-[0.15em] text-white border border-white/20 hover:border-cq/40 hover:text-cq transition-colors">
              DJ Sessions
            </Link>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3">
          {['R&B', 'Hip-Hop', 'Afrobeats', 'Soul', 'Electronic', 'Jazz'].map(genre => (
            <Link
              key={genre}
              href={`/closequarterz/discover?genre=${encodeURIComponent(genre)}`}
              className="border border-white/[0.08] hover:border-cq/40 p-6 group transition-colors"
            >
              <span className="font-display text-lg font-black uppercase text-white/60 group-hover:text-cq transition-colors">{genre}</span>
            </Link>
          ))}
        </div>
      </section>

      {/* Property badge */}
      <section className="border-t border-white/[0.06] py-12 text-center">
        <p className="font-body text-xs uppercase tracking-[0.3em] text-white/20">
          A{' '}<Link href="/" className="text-white/30 hover:text-white/50 transition-colors">LoveNRnB</Link>{' '}property
        </p>
      </section>

    </main>
  )
}
