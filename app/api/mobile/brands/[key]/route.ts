import { NextResponse } from 'next/server'
import { getTopVideos } from '@/lib/closequarterz/videos'
import { loadLiveMarkets } from '@/lib/live-markets'
import { publicOrigin, absoluteUrl } from '@/lib/mobile-url'
import { BRAND_KEYS, brandContent } from '@/lib/mobile-brands'
import { loadMobileEvents, type BrandKey } from '@/lib/mobile-events'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export async function GET(_req: Request, { params }: { params: Promise<{ key: string }> }) {
  const { key } = await params
  if (!BRAND_KEYS.includes(key as BrandKey)) return NextResponse.json({ error: 'Not found' }, { status: 404 })
  const origin = publicOrigin()
  const brand = brandContent(key as BrandKey, origin)
  // Events: the same published-event query as the public listing, grouped by brand rule.
  const all = await loadMobileEvents(origin)
  const events = all.filter((e) => e.brandKey === brand.key)

  let markets: { city: string; state: string; dateLabel: string; description: string; slug: string | null }[] = []
  if (brand.key === 'live') {
    const found = await loadLiveMarkets().catch(() => [])
    markets = found.map((m) => ({
      city: m.city,
      state: m.state,
      dateLabel: m.dateLabel,
      description: m.description,
      slug: m.href.startsWith('/e/') ? m.href.slice(3) : null,
    }))
  }

  let videos: { id: string; youtubeId: string; title: string | null; thumbnailUrl: string | null; artistName: string | null; viewCount: number | null }[] = []
  if (brand.key === 'closequarterz') {
    const rows = await getTopVideos(3).catch(() => [])
    videos = rows.map((v) => ({
      id: v.id,
      youtubeId: v.youtubeId,
      title: v.title,
      thumbnailUrl: absoluteUrl(v.thumbnailUrl),
      artistName: v.artistName,
      viewCount: v.viewCount,
    }))
  }

  return NextResponse.json({ brand, events, markets, videos }, { headers: { 'Cache-Control': 'public, s-maxage=60, stale-while-revalidate=300' } })
}
