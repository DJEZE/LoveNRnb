import { NextResponse } from 'next/server'
import { absoluteUrl } from '@/lib/mobile-url'
import { getPrisma } from '@/lib/tickets/db'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

/** One published Close Quarterz session (the same rows the website's session pages list). */
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const v = await getPrisma().cQVideo.findFirst({
    where: { id, isPublished: true },
    select: {
      id: true, youtubeId: true, title: true, description: true, thumbnailUrl: true, viewCount: true,
      durationSecs: true, publishedAt: true, artistName: true, genre: true, secondaryGenres: true,
      category: true, instagramUrl: true,
    },
  })
  if (!v) return NextResponse.json({ error: 'Not found' }, { status: 404 })
  return NextResponse.json({
    session: {
      ...v,
      thumbnailUrl: absoluteUrl(v.thumbnailUrl),
      publishedAt: v.publishedAt?.toISOString() ?? null,
      watchUrl: `https://www.youtube.com/watch?v=${v.youtubeId}`,
    },
  }, { headers: { 'Cache-Control': 'public, s-maxage=60, stale-while-revalidate=300' } })
}
