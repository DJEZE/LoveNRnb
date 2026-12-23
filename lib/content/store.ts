import crypto from 'node:crypto'
import { Prisma } from '@prisma/client'
import { getPrisma } from '@/lib/tickets/db'

/** Brand website content (20261227000000_brand_content). Reads fail soft until the SQL is run. */

import { CONTENT_SITES, type ContentItem, type ContentKind, type ContentSite } from './kinds'
export * from './kinds'

type Row = { id: string; sites: string[]; kind: string; title: string; summary: string | null; body: string | null; image_urls: string[]; video_url: string | null; link_url: string | null; event_id: string | null; published: boolean; published_at: Date | null; sort_order: number }
const toItem = (r: Row): ContentItem => ({
  id: r.id, sites: r.sites.filter((s): s is ContentSite => (CONTENT_SITES as readonly string[]).includes(s)), kind: r.kind as ContentKind,
  title: r.title, summary: r.summary, body: r.body, imageUrls: r.image_urls ?? [], videoUrl: r.video_url, linkUrl: r.link_url,
  eventId: r.event_id, published: r.published, publishedAt: r.published_at, sortOrder: r.sort_order,
})

/** Published items for one site, newest first. Optionally only some kinds. */
export async function contentForSite(site: ContentSite, kinds?: ContentKind[], limit = 60): Promise<ContentItem[]> {
  try {
    const rows = await getPrisma().$queryRaw<Row[]>(Prisma.sql`
      SELECT * FROM brand_content WHERE published AND ${site} = ANY(sites)
      ${kinds?.length ? Prisma.sql`AND kind IN (${Prisma.join(kinds)})` : Prisma.empty}
      ORDER BY sort_order DESC, COALESCE(published_at, created_at) DESC LIMIT ${limit}`)
    return rows.map(toItem)
  } catch {
    return []
  }
}

export async function allContent(): Promise<ContentItem[]> {
  try {
    return (await getPrisma().$queryRaw<Row[]>(Prisma.sql`SELECT * FROM brand_content ORDER BY COALESCE(published_at, created_at) DESC LIMIT 500`)).map(toItem)
  } catch {
    return []
  }
}

export async function saveContent(item: Omit<ContentItem, 'id' | 'publishedAt'> & { id?: string | null }): Promise<string> {
  const id = item.id || crypto.randomUUID()
  await getPrisma().$executeRaw(Prisma.sql`
    INSERT INTO brand_content (id, sites, kind, title, summary, body, image_urls, video_url, link_url, event_id, published, published_at, sort_order)
    VALUES (${id}, ${item.sites}::text[], ${item.kind}, ${item.title}, ${item.summary}, ${item.body}, ${item.imageUrls}::text[], ${item.videoUrl}, ${item.linkUrl}, ${item.eventId},
      ${item.published}, ${item.published ? new Date() : null}, ${item.sortOrder})
    ON CONFLICT (id) DO UPDATE SET sites = EXCLUDED.sites, kind = EXCLUDED.kind, title = EXCLUDED.title, summary = EXCLUDED.summary,
      body = EXCLUDED.body, image_urls = EXCLUDED.image_urls, video_url = EXCLUDED.video_url, link_url = EXCLUDED.link_url,
      event_id = EXCLUDED.event_id, published = EXCLUDED.published,
      published_at = CASE WHEN EXCLUDED.published AND brand_content.published_at IS NULL THEN now() WHEN NOT EXCLUDED.published THEN NULL ELSE brand_content.published_at END,
      sort_order = EXCLUDED.sort_order, updated_at = now()`)
  return id
}

export async function deleteContent(id: string): Promise<void> {
  await getPrisma().$executeRaw(Prisma.sql`DELETE FROM brand_content WHERE id = ${id}`)
}

/** YouTube / Vimeo link → embeddable URL. Anything else is linked, not embedded. */
export function embedUrl(url: string | null): string | null {
  if (!url) return null
  try {
    const u = new URL(url)
    if (/(^|\.)youtube\.com$/.test(u.hostname) && u.searchParams.get('v')) return `https://www.youtube-nocookie.com/embed/${encodeURIComponent(u.searchParams.get('v')!)}`
    if (u.hostname === 'youtu.be') return `https://www.youtube-nocookie.com/embed/${encodeURIComponent(u.pathname.slice(1))}`
    if (/(^|\.)vimeo\.com$/.test(u.hostname) && /^\/\d+/.test(u.pathname)) return `https://player.vimeo.com/video${u.pathname.match(/^\/\d+/)![0]}`
  } catch { /* not a URL */ }
  return null
}

/** Only https links are stored. */
export function cleanUrl(v: unknown): string | null {
  if (typeof v !== 'string') return null
  const t = v.trim()
  return /^https:\/\/[^\s]+$/.test(t) || /^\/[^\s]*$/.test(t) ? t.slice(0, 1000) : null
}
