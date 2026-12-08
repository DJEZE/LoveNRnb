import { getPrisma } from '@/lib/tickets/db'
import type { CQCategory } from '@prisma/client'

const CHANNEL_HANDLE = 'closequarterz1'
const YT_API_BASE = 'https://www.googleapis.com/youtube/v3'

function getApiKey(): string {
  // Vercel stores this key as the sensitive var YOUTUBE_DATA_API. Keep the fallback.
  const key = process.env.YOUTUBE_API_KEY ?? process.env.YOUTUBE_DATA_API
  if (!key) throw new Error('Missing YOUTUBE_API_KEY or YOUTUBE_DATA_API')
  return key
}

// Parse ISO 8601 duration (PT4M13S) → seconds
function parseDuration(iso: string): number {
  const m = iso.match(/PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?/)
  if (!m) return 0
  return (parseInt(m[1] ?? '0') * 3600) + (parseInt(m[2] ?? '0') * 60) + parseInt(m[3] ?? '0')
}

// Guess category and artist from video title
function autoClassify(title: string, description: string): {
  suggestedArtist: string | null
  suggestedCategory: CQCategory | null
} {
  const t = title.toLowerCase()
  const isDJ = /\bdj\b/.test(t) || /dj session/i.test(t) || /dj mix/i.test(t) || /dj set/i.test(t)
  const suggestedCategory: CQCategory = isDJ ? 'dj_session' : 'artist_session'

  // Common title patterns: "ARTIST | Close Quarterz", "ARTIST - Session", "ARTIST x Close Quarterz"
  let suggestedArtist: string | null = null
  const patterns = [
    /^(.+?)\s*[|]\s*close quarterz/i,
    /^(.+?)\s*[-–]\s*(?:close quarterz|session|dj set|dj session|mix)/i,
    /^(.+?)\s*[x×]\s*close quarterz/i,
    /^close quarterz\s*[|x×:-]\s*(.+)/i,
  ]
  for (const re of patterns) {
    const m = title.match(re)
    if (m) { suggestedArtist = m[1].trim(); break }
  }
  // Fallback: first segment before any separator
  if (!suggestedArtist) {
    const seg = title.split(/[||\-–x×]/)[0].trim()
    if (seg && seg.length < 50) suggestedArtist = seg
  }

  return { suggestedArtist, suggestedCategory }
}

function isShort(durationSecs: number, title: string, description: string): boolean {
  if (durationSecs > 0 && durationSecs < 65) return true
  if (/#shorts/i.test(title) || /#shorts/i.test(description ?? '')) return true
  return false
}

async function getChannelId(): Promise<string> {
  const key = getApiKey()
  const res = await fetch(
    `${YT_API_BASE}/channels?part=id&forHandle=${CHANNEL_HANDLE}&key=${key}`
  )
  const data = await res.json()
  const id = data.items?.[0]?.id
  if (!id) throw new Error(`Channel @${CHANNEL_HANDLE} not found`)
  return id
}

async function getUploadPlaylistId(channelId: string): Promise<string> {
  const key = getApiKey()
  const res = await fetch(
    `${YT_API_BASE}/channels?part=contentDetails&id=${channelId}&key=${key}`
  )
  const data = await res.json()
  const playlistId = data.items?.[0]?.contentDetails?.relatedPlaylists?.uploads
  if (!playlistId) throw new Error('Could not find uploads playlist')
  return playlistId
}

async function getAllPlaylistVideoIds(playlistId: string): Promise<string[]> {
  const key = getApiKey()
  const ids: string[] = []
  let pageToken: string | undefined

  do {
    const url = new URL(`${YT_API_BASE}/playlistItems`)
    url.searchParams.set('part', 'contentDetails')
    url.searchParams.set('playlistId', playlistId)
    url.searchParams.set('maxResults', '50')
    url.searchParams.set('key', key)
    if (pageToken) url.searchParams.set('pageToken', pageToken)

    const res = await fetch(url.toString())
    const data = await res.json()
    for (const item of data.items ?? []) {
      const vid = item.contentDetails?.videoId
      if (vid) ids.push(vid)
    }
    pageToken = data.nextPageToken
  } while (pageToken)

  return ids
}

async function getVideoDetails(videoIds: string[]): Promise<any[]> {
  const key = getApiKey()
  const details: any[] = []

  // Batch in groups of 50
  for (let i = 0; i < videoIds.length; i += 50) {
    const batch = videoIds.slice(i, i + 50).join(',')
    const res = await fetch(
      `${YT_API_BASE}/videos?part=snippet,statistics,contentDetails&id=${batch}&key=${key}`
    )
    const data = await res.json()
    details.push(...(data.items ?? []))
  }

  return details
}

export type SyncResult = {
  imported: number
  updated: number
  skipped: number
  errors: string[]
}

export async function syncCQChannel(): Promise<SyncResult> {
  const prisma = getPrisma()
  const result: SyncResult = { imported: 0, updated: 0, skipped: 0, errors: [] }

  const channelId = await getChannelId()
  const playlistId = await getUploadPlaylistId(channelId)
  const videoIds = await getAllPlaylistVideoIds(playlistId)
  const videos = await getVideoDetails(videoIds)
  const now = new Date()

  for (const v of videos) {
    try {
      const youtubeId: string = v.id
      const snippet = v.snippet ?? {}
      const stats = v.statistics ?? {}
      const content = v.contentDetails ?? {}

      const durationSecs = parseDuration(content.duration ?? '')
      const title: string = snippet.title ?? ''
      const description: string = snippet.description ?? ''
      const short = isShort(durationSecs, title, description)
      const thumbnailUrl: string =
        snippet.thumbnails?.maxres?.url ??
        snippet.thumbnails?.high?.url ??
        snippet.thumbnails?.medium?.url ?? ''
      const publishedAt = snippet.publishedAt ? new Date(snippet.publishedAt) : null
      const viewCount = stats.viewCount ? parseInt(stats.viewCount) : null
      const likeCount = stats.likeCount ? parseInt(stats.likeCount) : null

      const { suggestedArtist, suggestedCategory } = autoClassify(title, description)

      // Check if already exists
      const existing = await prisma.cQVideo.findUnique({ where: { youtubeId } })

      if (existing) {
        // Always refresh YouTube stats; never overwrite editorial fields
        await prisma.cQVideo.update({
          where: { youtubeId },
          data: {
            title,
            description,
            thumbnailUrl,
            viewCount,
            likeCount,
            durationSecs,
            publishedAt,
            isShort: short,
            suggestedArtist,
            suggestedCategory,
            lastSyncedAt: now,
          },
        })
        result.updated++
      } else {
        await prisma.cQVideo.create({
          data: {
            youtubeId,
            title,
            description,
            thumbnailUrl,
            viewCount,
            likeCount,
            durationSecs,
            publishedAt,
            isShort: short,
            suggestedArtist,
            suggestedCategory,
            lastSyncedAt: now,
          },
        })
        result.imported++
      }
    } catch (err) {
      result.errors.push(`${v.id}: ${String(err)}`)
    }
  }

  return result
}
