import { getPrisma } from '@/lib/tickets/db'
import type { CQCategory } from '@prisma/client'

export type CQVideoRow = {
  id: string
  youtubeId: string
  title: string
  thumbnailUrl: string | null
  viewCount: number | null
  durationSecs: number | null
  publishedAt: Date | null
  artistName: string | null
  genre: string | null
  category: CQCategory | null
  isFeatured: boolean
}

const SELECT = {
  id: true,
  youtubeId: true,
  title: true,
  thumbnailUrl: true,
  viewCount: true,
  durationSecs: true,
  publishedAt: true,
  artistName: true,
  genre: true,
  category: true,
  isFeatured: true,
}

export async function getTopVideos(limit = 3): Promise<CQVideoRow[]> {
  return getPrisma().cQVideo.findMany({
    where: { isPublished: true, isShort: false },
    orderBy: { viewCount: 'desc' },
    take: limit,
    select: SELECT,
  })
}

export async function getVideosByCategory(category: CQCategory): Promise<CQVideoRow[]> {
  return getPrisma().cQVideo.findMany({
    where: { isPublished: true, isShort: false, category },
    orderBy: { publishedAt: 'desc' },
    select: SELECT,
  })
}
