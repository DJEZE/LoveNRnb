import { NextResponse } from 'next/server'
import { getTopVideos, getVideosByCategory } from '@/lib/closequarterz/videos'
import { loadLiveMarkets } from '@/lib/live-markets'
import { publicOrigin, absoluteUrl } from '@/lib/mobile-url'
import { BRAND_KEYS } from '@/lib/mobile-brands'
import { docToAppContent, loadBrandDoc } from '@/lib/brand-doc'
import { loadMobileEvents, type BrandKey } from '@/lib/mobile-events'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export async function GET(_req: Request, { params }: { params: Promise<{ key: string }> }) {
  const { key } = await params
  if (!BRAND_KEYS.includes(key as BrandKey)) return NextResponse.json({ error: 'Not found' }, { status: 404 })
  const origin = publicOrigin()
  // Admin-edited content (BrandContent table), falling back to the built-in copy in lib/mobile-brands.ts.
  const brand = docToAppContent(key as BrandKey, await loadBrandDoc(key as BrandKey), origin)
  // This screen shows the DJEZE & Friends art. The Home tile and the website keep the photo, and an image picked in admin wins.
  if (brand.key === 'baldkittyfridays' && brand.heroImage?.endsWith('/images/artists/djeze.jpg')) {
    brand.heroImage = `${origin}/images/brands/djeze-and-friends-cover.jpg`
  }
  // Events: the same published-event query as the public listing, grouped by brand rule.
  const all = await loadMobileEvents(origin, brand.key === 'fiftyfridays')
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

  type Session = {
    id: string
    youtubeId: string
    title: string
    thumbnailUrl: string | null
    artistName: string | null
    genre: string | null
    category: string | null
    viewCount: number | null
  }
  let videos: Session[] = []
  let moreVideos: Session[] = []
  if (brand.key === 'closequarterz') {
    const shape = (v: Awaited<ReturnType<typeof getTopVideos>>[number]): Session => ({
      id: v.id,
      youtubeId: v.youtubeId,
      title: v.title,
      thumbnailUrl: absoluteUrl(v.thumbnailUrl),
      artistName: v.artistName,
      genre: v.genre,
      category: v.category,
      viewCount: v.viewCount,
    })
    // Top 3 by views, exactly like the website's Close Quarterz home. The rest are every published
    // artist and DJ session (the website's Sessions and DJ Sessions pages), newest first.
    const top = await getTopVideos(3).catch(() => [])
    const [artists, djs] = await Promise.all([
      getVideosByCategory('artist_session').catch(() => []),
      getVideosByCategory('dj_session').catch(() => []),
    ])
    const topIds = new Set(top.map((v) => v.id))
    videos = top.map(shape)
    moreVideos = [...artists, ...djs]
      .filter((v) => !topIds.has(v.id))
      .sort((a, b) => (b.publishedAt?.getTime() ?? 0) - (a.publishedAt?.getTime() ?? 0))
      .map(shape)
  }

  return NextResponse.json({ brand, events, markets, videos, moreVideos }, { headers: { 'Cache-Control': 'public, s-maxage=60, stale-while-revalidate=300' } })
}
