import type { Metadata } from 'next'
import { getVideosByCategory } from '@/lib/closequarterz/videos'

export const dynamic = 'force-dynamic'

export const metadata: Metadata = {
  title: 'Artist Sessions',
  description: 'Artist sessions from Close Quarterz. Intimate performances in Houston.',
}

function fmtViews(n: number | null) {
  if (!n) return null
  if (n >= 1000) return `${(n / 1000).toFixed(1)}k views`
  return `${n} views`
}

export default async function SessionsPage() {
  const videos = await getVideosByCategory('artist_session')

  return (
    <main className="pt-16">
      <section className="max-w-7xl mx-auto px-4 pt-20 pb-8">
        <p className="font-body text-2xs uppercase tracking-[0.3em] text-cq mb-4">Close Quarterz</p>
        <h1 className="font-display text-5xl md:text-7xl font-black uppercase leading-none mb-4">Artist Sessions</h1>
        <p className="font-body text-base text-white/40 max-w-lg">In-person artist performances. Up close, unfiltered, unforgettable.</p>
      </section>

      <section className="max-w-7xl mx-auto px-4 py-16">
        {videos.length === 0 ? (
          <div className="border border-white/[0.06] p-20 text-center">
            <p className="font-body text-sm text-white/30 uppercase tracking-[0.2em]">Sessions coming soon</p>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
            {videos.map(v => (
              <a key={v.id} href={`https://youtube.com/watch?v=${v.youtubeId}`} target="_blank" rel="noopener noreferrer" className="group block">
                <div className="aspect-video relative overflow-hidden mb-4 bg-white/[0.03]">
                  {v.thumbnailUrl ? (
                    <img src={v.thumbnailUrl} alt={v.title} className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500" />
                  ) : (
                    <div className="w-full h-full flex items-center justify-center">
                      <div className="w-12 h-12 rounded-full border border-cq/30 group-hover:border-cq transition-colors flex items-center justify-center">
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
                    <span className="font-body text-2xs uppercase tracking-[0.15em] text-cq bg-black/70 px-2 py-1">Artist Session</span>
                  </div>
                </div>
                {v.genre && <p className="font-body text-2xs uppercase tracking-[0.2em] text-cq mb-1">{v.genre}</p>}
                <h3 className="font-display text-2xl font-black uppercase group-hover:text-cq transition-colors line-clamp-2">
                  {v.artistName ?? v.title}
                </h3>
                {v.artistName && <p className="font-body text-xs text-white/30 mt-1 truncate">{v.title}</p>}
                {fmtViews(v.viewCount) && <p className="font-body text-xs text-white/25 mt-1">{fmtViews(v.viewCount)}</p>}
              </a>
            ))}
          </div>
        )}
      </section>
    </main>
  )
}
