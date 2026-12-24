import { Prisma } from '@prisma/client'
import { getPrisma } from '@/lib/tickets/db'
import type { VideoCategory } from './brands'
import { loadSettingsFresh, type YoutubeSource } from './settings'

/**
 * Brings in public videos from the YouTube channels and playlists listed in Admin → Website content → Fifty Hospitality website → Videos.
 * Close Quarterz has its own sync, so it is not needed here. Videos that become private are taken down; titles an
 * admin changed are kept.
 */
const API = 'https://www.googleapis.com/youtube/v3'
type Get = (path: string) => Promise<Record<string, any>>

export function guessCategory(title: string): VideoCategory | null {
  if (/behind the scenes|\bbts\b/i.test(title)) return 'behind_the_scenes'
  if (/recap|after\s?movie/i.test(title)) return /fest/i.test(title) ? 'festival_recap' : 'event_recap'
  if (/\bdj (set|mix|session)\b/i.test(title)) return 'dj_set'
  if (/\btour\b/i.test(title)) return 'tour'
  if (/perform|live at/i.test(title)) return 'performance'
  return null
}

const seconds = (iso: string) => { const m = /PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?/.exec(iso ?? ''); return m ? Number(m[1] ?? 0) * 3600 + Number(m[2] ?? 0) * 60 + Number(m[3] ?? 0) : 0 }

async function sourceVideos(s: YoutubeSource, get: Get): Promise<string[]> {
  let playlist = s.id
  if (s.type === 'channel') {
    const q = s.id.startsWith('@') ? `forHandle=${encodeURIComponent(s.id.slice(1))}` : `id=${encodeURIComponent(s.id)}`
    playlist = (await get(`/channels?part=contentDetails&${q}`)).items?.[0]?.contentDetails?.relatedPlaylists?.uploads
    if (!playlist) throw new Error(`YouTube channel ${s.id} was not found`)
  }
  const ids: string[] = []
  let page = ''
  for (let n = 0; n < 10; n++) {
    const r = await get(`/playlistItems?part=contentDetails&maxResults=50&playlistId=${encodeURIComponent(playlist)}${page ? `&pageToken=${page}` : ''}`)
    for (const i of r.items ?? []) if (i.contentDetails?.videoId) ids.push(i.contentDetails.videoId)
    if (!r.nextPageToken) break
    page = r.nextPageToken
  }
  return [...new Set(ids)]
}

export async function syncYoutubeSources(fetchImpl: typeof fetch = fetch): Promise<{ added: number; removed: number; errors: string[] }> {
  const out = { added: 0, removed: 0, errors: [] as string[] }
  const key = process.env.YOUTUBE_API_KEY ?? process.env.YOUTUBE_DATA_API
  if (!key) return { ...out, errors: ['YOUTUBE_DATA_API is not set in Vercel'] }
  const get: Get = async (path) => {
    const res = await fetchImpl(`${API}${path}&key=${key}`)
    if (!res.ok) throw new Error(`YouTube answered ${res.status}`)
    return res.json()
  }
  const db = getPrisma()
  const live = new Set<string>()
  for (const s of (await loadSettingsFresh()).youtubeSources) {
    try {
      const ids = await sourceVideos(s, get)
      for (let i = 0; i < ids.length; i += 50) {
        const r = await get(`/videos?part=snippet,contentDetails,status&id=${ids.slice(i, i + 50).join(',')}`)
        for (const v of r.items ?? []) {
          if (v.status?.privacyStatus !== 'public' || v.status?.embeddable === false || v.snippet?.liveBroadcastContent === 'upcoming') continue
          live.add(v.id)
          const secs = seconds(v.contentDetails?.duration)
          out.added += await db.$executeRaw(Prisma.sql`
            INSERT INTO fhg_media (key, source, kind, youtube_id, title, description, brands, category, taken_on, is_short)
            VALUES (${`yt:${v.id}`}, 'youtube', 'video', ${v.id}, ${String(v.snippet.title).slice(0, 200)}, ${String(v.snippet.description ?? '').slice(0, 1500) || null}, ${[s.brand]}::text[],
              ${s.category ?? guessCategory(v.snippet.title)}, ${String(v.snippet.publishedAt).slice(0, 10)}::date, ${(secs > 0 && secs < 65) || /#shorts/i.test(v.snippet.title)})
            ON CONFLICT (key) DO UPDATE SET published = true, updated_at = now() WHERE fhg_media.source = 'youtube' AND NOT fhg_media.published`)
        }
      }
    } catch (e) {
      out.errors.push(`${s.id}: ${e instanceof Error ? e.message : 'failed'}`)
    }
  }
  // Only when every source answered, so an outage never empties the library.
  if (out.errors.length === 0) out.removed = await db.$executeRaw(Prisma.sql`UPDATE fhg_media SET published = false, updated_at = now() WHERE source = 'youtube' AND published AND NOT (youtube_id = ANY(${[...live]}::text[]))`)
  return out
}
