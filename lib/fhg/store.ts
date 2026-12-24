import { Prisma } from '@prisma/client'
import { unstable_cache } from 'next/cache'
import { loadBrandDoc } from '@/lib/brand-doc'
import { CQ_STATIC_VIDEO_IDS } from '@/lib/closequarterz/site-media'
import { allContent } from '@/lib/content/store'
import { notRecurring } from '@/lib/fiftyfridays/config'
import { displayHosts } from '@/lib/hosts/label'
import { loadEventHosts } from '@/lib/hosts/store'
import { OTW_VIDEOS } from '@/lib/offthewall-videos'
import { getPrisma } from '@/lib/tickets/db'
import { ownerForHost } from './brands'
import { buildLibrary, publicLibrary, youtubeId, type AlbumRow, type EventFacts, type Library, type MediaRow } from './library'
import type { FhgSettings } from './settings'
import { youtubeTitles } from './youtube-titles'

/** Reads and writes for the Fifty Hospitality tables (20261229000000). Reads fail soft until the SQL is run. */

export const MEDIA_TAG = 'fhg-media'
const soft = async <T>(run: () => Promise<T>, fallback: T): Promise<T> => { try { return await run() } catch { return fallback } }

export async function fhgReady(): Promise<boolean> {
  return soft(async () => { await getPrisma().$queryRaw`SELECT 1 FROM fhg_media, fhg_albums, fhg_inquiries, fhg_subscribers, fhg_stats LIMIT 1`; return true }, false)
}

/** Facts for events that are already public. Drafts, holds and private events are never read. */
async function publicEventFacts(ids: string[]): Promise<Map<string, EventFacts>> {
  if (ids.length === 0) return new Map()
  const rows = await getPrisma().event.findMany({
    where: { id: { in: ids }, status: 'published', confirmation: 'founder_confirmed', isSample: false, ...notRecurring },
    select: { id: true, name: true, startsAt: true, brand: true, venue: { select: { name: true, city: true, timezone: true } } },
  })
  const hosts = await loadEventHosts(rows.map((r) => r.id))
  return new Map(rows.map((r) => {
    const host = displayHosts(hosts.get(r.id), r.brand).primary
    return [r.id, { id: r.id, name: r.name, venue: r.venue.name, city: r.venue.city, date: new Intl.DateTimeFormat('en-CA', { timeZone: r.venue.timezone }).format(r.startsAt), owner: host ? ownerForHost(host.slug) : null }]
  }))
}

export const mediaRows = () => soft(() => getPrisma().$queryRaw<MediaRow[]>`
  SELECT key, source, kind, url, youtube_id, thumb_url, title, description, alt, brands, albums, category, city, venue, taken_on::text AS taken_on, photographer, is_short, hidden, published, featured, homepage, sort_order
  FROM fhg_media ORDER BY sort_order NULLS LAST, created_at DESC LIMIT 5000`, [] as MediaRow[])
export const albumRows = () => soft(() => getPrisma().$queryRaw<AlbumRow[]>`
  SELECT slug, title, brand, description, cover_url, event_id, event_date::text AS event_date, venue, city, photographer, downloads, hidden, featured, sort_order FROM fhg_albums ORDER BY sort_order NULLS LAST LIMIT 1000`, [] as AlbumRow[])

/** Everything, including hidden items. For the admin. */
export async function loadLibraryFresh(): Promise<Library> {
  const [fest, live, offthewall, content, cq, rows, albums] = await Promise.all([
    soft(() => loadBrandDoc('fest'), null), soft(() => loadBrandDoc('live'), null), soft(() => loadBrandDoc('offthewall'), null), allContent(),
    soft(() => getPrisma().cQVideo.findMany({
      // The owner asked for the CARRO live session by name, so it does not wait for review.
      where: { OR: [{ isPublished: true }, { isShort: false, title: { contains: 'carro', mode: 'insensitive' } }] }, orderBy: { publishedAt: 'desc' },
      select: { isPublished: true, youtubeId: true, title: true, description: true, publishedAt: true, isShort: true, category: true, artistName: true, isFeatured: true, thumbnailUrl: true },
    }), []),
    mediaRows(), albumRows(),
  ])
  const events = await soft(() => publicEventFacts([...new Set([...content.map((c) => c.eventId), ...albums.map((a) => a.event_id)].filter((x): x is string => !!x))]), new Map<string, EventFacts>())
  // Close Quarterz titles already come from YouTube every day; everything else is looked up here.
  const synced = new Set(cq.map((v) => v.youtubeId))
  const fallback = cq.some((v) => v.isPublished) ? [] : CQ_STATIC_VIDEO_IDS.filter((id) => !synced.has(id))
  const titles = await youtubeTitles([...fallback, ...OTW_VIDEOS.map((v) => v.id), ...content.map((c) => youtubeId(c.videoUrl))].filter((x): x is string => !!x && !synced.has(x)))
  return buildLibrary({
    titles, docs: { fest, live, offthewall }, content, cqFallback: CQ_STATIC_VIDEO_IDS, otwVideos: OTW_VIDEOS, rows, albumRows: albums, events,
    cq: cq.map(({ isPublished, ...v }) => ({ ...v, unreviewed: !isPublished, description: v.description?.slice(0, 1500) ?? null, publishedAt: v.publishedAt?.toISOString() ?? null })),
  })
}

const cachedLibrary = unstable_cache(loadLibraryFresh, ['fhg-library'], { revalidate: 120, tags: [MEDIA_TAG] })

/** What the website shows. New photos and videos on any brand site appear within about two minutes. */
export async function loadPublicLibrary(settings: FhgSettings): Promise<Library> {
  const hidden = Object.entries(settings.brands).filter(([, b]) => b?.hidden).map(([k]) => k)
  return publicLibrary(await soft(cachedLibrary, { items: [], albums: [] }), hidden)
}

/* ── Inquiries: business contacts, never added to a marketing list ───────────────────────────── */

export const INQUIRY_STATUSES = ['new', 'contacted', 'meeting_scheduled', 'proposal_sent', 'negotiating', 'closed_won', 'closed_lost'] as const
export type InquiryStatus = (typeof INQUIRY_STATUSES)[number]
export const INQUIRY_STATUS_LABEL: Record<InquiryStatus, string> = {
  new: 'New', contacted: 'Contacted', meeting_scheduled: 'Meeting Scheduled', proposal_sent: 'Proposal Sent', negotiating: 'Negotiating', closed_won: 'Closed Won', closed_lost: 'Closed Lost',
}
export type Inquiry = {
  id: string; kind: 'partnership' | 'contact'; status: InquiryStatus; name: string; email: string; company: string | null; job_title: string | null; phone: string | null; website: string | null
  partnership_type: string | null; brand: string | null; budget: string | null; city: string | null; timeline: string | null; message: string; notes: string | null; created_at: Date
}
export async function insertInquiry(q: Omit<Inquiry, 'id' | 'status' | 'notes' | 'created_at'>): Promise<string> {
  const id = crypto.randomUUID()
  await getPrisma().$executeRaw(Prisma.sql`
    INSERT INTO fhg_inquiries (id, kind, name, email, company, job_title, phone, website, partnership_type, brand, budget, city, timeline, message)
    VALUES (${id}, ${q.kind}, ${q.name}, ${q.email}, ${q.company}, ${q.job_title}, ${q.phone}, ${q.website}, ${q.partnership_type}, ${q.brand}, ${q.budget}, ${q.city}, ${q.timeline}, ${q.message})`)
  return id
}
export const listInquiries = (kind: 'partnership' | 'contact') => soft(() => getPrisma().$queryRaw<Inquiry[]>`SELECT * FROM fhg_inquiries WHERE kind = ${kind} ORDER BY created_at DESC LIMIT 500`, [] as Inquiry[])
export async function updateInquiry(id: string, status: InquiryStatus, notes: string | null): Promise<void> {
  await getPrisma().$executeRaw`UPDATE fhg_inquiries SET status = ${status}, notes = ${notes}, updated_at = now() WHERE id = ${id}`
}

/* ── Daily counts: no visitor details ────────────────────────────────────────────────────────── */

export const METRICS = ['page_view', 'brand_view', 'event_view', 'ticket_click', 'gallery_view', 'album_view', 'video_play', 'partnership_inquiry', 'contact_submission', 'newsletter_signup'] as const
export type Metric = (typeof METRICS)[number]
export async function count(metric: Metric, key: string): Promise<void> {
  await soft(() => getPrisma().$executeRaw`
    INSERT INTO fhg_stats (day, metric, key, count) VALUES ((now() AT TIME ZONE 'America/Chicago')::date, ${metric}, ${key.slice(0, 120)}, 1)
    ON CONFLICT (day, metric, key) DO UPDATE SET count = fhg_stats.count + 1`, 0)
}
export const statTotals = (days: number) => soft(() => getPrisma().$queryRaw<{ metric: string; key: string; total: number }[]>`
  SELECT metric, key, SUM(count)::int AS total FROM fhg_stats WHERE day > (now() AT TIME ZONE 'America/Chicago')::date - ${days}::int GROUP BY metric, key ORDER BY total DESC LIMIT 1000`, [])
