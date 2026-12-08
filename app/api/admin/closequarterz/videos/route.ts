import { NextRequest, NextResponse } from 'next/server'
import { verifySession, SESSION_COOKIE } from '@/lib/admin/auth'
import { getPrisma } from '@/lib/tickets/db'

export async function GET(req: NextRequest) {
  const token = req.cookies.get(SESSION_COOKIE)?.value ?? ''
  const admin = await verifySession(token)
  if (!admin) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const { searchParams } = new URL(req.url)
  const filter = searchParams.get('filter') ?? 'all' // all | needs_review | published

  const where: Record<string, unknown> = { isShort: false }
  if (filter === 'needs_review') where.isPublished = false
  if (filter === 'published') where.isPublished = true

  const videos = await getPrisma().cQVideo.findMany({
    where,
    orderBy: { viewCount: 'desc' },
    select: {
      id: true, youtubeId: true, title: true, thumbnailUrl: true,
      viewCount: true, likeCount: true, durationSecs: true, publishedAt: true,
      isShort: true, isPublished: true, isFeatured: true, category: true,
      artistName: true, genre: true, secondaryGenres: true, instagramUrl: true,
      suggestedArtist: true, suggestedCategory: true, lastSyncedAt: true,
    },
  })

  return NextResponse.json({ videos })
}
