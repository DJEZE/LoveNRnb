'use server'

import { Prisma } from '@prisma/client'
import { cookies } from 'next/headers'
import { revalidatePath } from 'next/cache'
import { SESSION_COOKIE, verifySession } from '@/lib/admin/auth'
import { getPrisma } from '@/lib/tickets/db'
import { FHG_BRANDS, isOwner, VIDEO_CATEGORIES } from './brands'
import { slugify, youtubeId } from './library'
import { loadSettingsFresh, refreshSite, safeUrl, sanitizeSettings, saveSettings, type FhgSettings } from './settings'
import { INQUIRY_STATUSES, updateInquiry, type InquiryStatus } from './store'
import { retrySubscribers } from './subscribers'
import { syncYoutubeSources } from './youtube'

/**
 * Fifty Hospitality admin changes. Every action checks the admin sign-in itself: hiding a button is not security.
 * Venue partners, door staff and 5IFTY Fridays team members do not have an admin session, so all of these refuse them.
 */
export type Result = { ok: boolean; message: string }

async function run(work: () => Promise<string>): Promise<Result> {
  const admin = await verifySession((await cookies()).get(SESSION_COOKIE)?.value ?? '')
  if (!admin) return { ok: false, message: 'Sign in again.' }
  try {
    const message = await work()
    refreshSite()
    revalidatePath('/admin/content/fifty-hospitality', 'layout')
    return { ok: true, message }
  } catch (e) {
    const m = e instanceof Error ? e.message : ''
    if (/does not exist/.test(m)) return { ok: false, message: 'Run the Fifty Hospitality SQL in Neon first.' }
    return { ok: false, message: e instanceof UserError ? m : 'That did not save. Try again.' }
  }
}
class UserError extends Error {}
const str = (v: unknown, max = 600) => (typeof v === 'string' ? v.trim().slice(0, max) : '')

/** Saves only the parts sent, on top of the latest saved version, so two open tabs don't undo each other. */
export async function saveSettingsAction(patch: Partial<FhgSettings>): Promise<Result> {
  return run(async () => {
    const now = await loadSettingsFresh()
    const allowed = Object.fromEntries(Object.entries(patch ?? {}).filter(([k]) => k in now)) as Partial<FhgSettings>
    const next = sanitizeSettings({ ...now, ...allowed, brands: { ...now.brands, ...(allowed.brands ?? {}) } })
    await saveSettings(next)
    return 'Saved'
  })
}

export async function resetSettingsAction(): Promise<Result> {
  return run(async () => { await saveSettings(null); return 'Back to the original wording and pictures' })
}

export type MediaPatch = Partial<{ hidden: boolean; featured: boolean; homepage: boolean; title: string; alt: string; description: string; photographer: string; category: string; brands: string[]; albums: string[]; date: string; city: string; venue: string; thumb: string }>
const COLUMN: Record<keyof MediaPatch, string> = { hidden: 'hidden', featured: 'featured', homepage: 'homepage', title: 'title', alt: 'alt', description: 'description', photographer: 'photographer', category: 'category', brands: 'brands', albums: 'albums', date: 'taken_on', city: 'city', venue: 'venue', thumb: 'thumb_url' }

function cleanPatch(p: MediaPatch): Prisma.Sql[] {
  const out: Prisma.Sql[] = []
  for (const k of Object.keys(p) as (keyof MediaPatch)[]) {
    const col = COLUMN[k]
    if (!col) continue
    const v = p[k], c = Prisma.raw(`"${col}"`)
    if (k === 'hidden' || k === 'featured' || k === 'homepage') out.push(Prisma.sql`${c} = ${v === true}`)
    else if (k === 'brands') { const b = (v as string[]).filter(isOwner); if (!b.length) throw new UserError('Pick at least one brand'); out.push(Prisma.sql`${c} = ${b}::text[]`) }
    else if (k === 'albums') out.push(Prisma.sql`${c} = ${(v as string[]).filter((x) => /^[a-z0-9-]{1,90}$/.test(x))}::text[]`)
    else if (k === 'category') out.push(Prisma.sql`${c} = ${(VIDEO_CATEGORIES as readonly string[]).includes(v as string) ? (v as string) : null}`)
    else if (k === 'date') out.push(Prisma.sql`${c} = ${/^\d{4}-\d{2}-\d{2}$/.test(v as string) ? (v as string) : null}::date`)
    else if (k === 'thumb') out.push(Prisma.sql`${c} = ${safeUrl(v)}`)
    else out.push(Prisma.sql`${c} = ${str(v, k === 'description' ? 3000 : 300) || null}`)
  }
  return out
}

/** Changes how items show on Fifty Hospitality only. The brand's own website is never touched. */
export async function updateMediaAction(items: { key: string; kind: 'photo' | 'video' }[], patch: MediaPatch): Promise<Result> {
  return run(async () => {
    const list = (Array.isArray(items) ? items : []).filter((i) => typeof i.key === 'string' && i.key.length <= 1000 && (i.kind === 'photo' || i.kind === 'video')).slice(0, 500)
    const set = cleanPatch(patch)
    if (!list.length || !set.length) throw new UserError('Nothing to change')
    await getPrisma().$transaction([
      getPrisma().$executeRaw(Prisma.sql`INSERT INTO fhg_media (key, source, kind) VALUES ${Prisma.join(list.map((i) => Prisma.sql`(${i.key}, 'override', ${i.kind})`))} ON CONFLICT (key) DO NOTHING`),
      getPrisma().$executeRaw(Prisma.sql`UPDATE fhg_media SET ${Prisma.join(set)}, updated_at = now() WHERE key IN (${Prisma.join(list.map((i) => i.key))})`),
    ])
    return patch.hidden === true ? 'Hidden from Fifty Hospitality. It still shows on its own brand site.' : 'Saved'
  })
}

/** Saves the order shown on screen. */
export async function orderMediaAction(items: { key: string; kind: 'photo' | 'video' }[]): Promise<Result> {
  return run(async () => {
    const list = items.filter((i) => typeof i.key === 'string' && (i.kind === 'photo' || i.kind === 'video')).slice(0, 1000)
    if (!list.length) throw new UserError('Nothing to order')
    // Below zero, so ordered items come before anything new.
    await getPrisma().$executeRaw(Prisma.sql`INSERT INTO fhg_media (key, source, kind, sort_order) VALUES ${Prisma.join(list.map((i, n) => Prisma.sql`(${i.key}, 'override', ${i.kind}, ${n - 100_000})`))}
      ON CONFLICT (key) DO UPDATE SET sort_order = EXCLUDED.sort_order, updated_at = now()`)
    return 'Order saved'
  })
}

export async function addPhotosAction(input: { urls: string[]; brand: string; album: string; photographer: string }): Promise<Result> {
  return run(async () => {
    const urls = (input.urls ?? []).map(safeUrl).filter((u): u is string => !!u).slice(0, 100)
    if (!urls.length) throw new UserError('Upload at least one photo')
    if (!isOwner(input.brand)) throw new UserError('Pick a brand')
    const albums = /^[a-z0-9-]{1,90}$/.test(input.album) ? [input.album] : []
    await getPrisma().$executeRaw(Prisma.sql`INSERT INTO fhg_media (key, source, kind, url, brands, albums, photographer) VALUES
      ${Prisma.join(urls.map((u) => Prisma.sql`(${u}, 'manual', 'photo', ${u}, ${[input.brand]}::text[], ${albums}::text[], ${str(input.photographer, 120) || null})`))} ON CONFLICT (key) DO NOTHING`)
    return `${urls.length} ${urls.length === 1 ? 'photo' : 'photos'} added`
  })
}

export async function addVideoAction(input: { url: string; title: string; brand: string; category: string; description: string }): Promise<Result> {
  return run(async () => {
    const id = youtubeId(input.url), file = id ? null : safeUrl(input.url)
    if (!id && !(file && /\.(mp4|webm)(\?|$)/i.test(file))) throw new UserError('Paste a YouTube link, or upload an MP4')
    if (!isOwner(input.brand)) throw new UserError('Pick a brand')
    let title = str(input.title, 200)
    // YouTube gives out a public video's title without a key.
    if (!title && id) title = str(((await fetch(`https://www.youtube.com/oembed?format=json&url=${encodeURIComponent(`https://www.youtube.com/watch?v=${id}`)}`).then((r) => (r.ok ? r.json() : null)).catch(() => null)) as { title?: string } | null)?.title, 200)
    if (!title) throw new UserError('Add a title')
    const cat = (VIDEO_CATEGORIES as readonly string[]).includes(input.category) ? input.category : null
    const added = await getPrisma().$executeRaw`
      INSERT INTO fhg_media (key, source, kind, url, youtube_id, title, description, brands, category, is_short) VALUES (${id ? `yt:${id}` : `file:${file}`}, 'manual', 'video', ${file}, ${id}, ${title}, ${str(input.description, 3000) || null}, ${[input.brand]}::text[], ${cat}, ${/\/shorts\//.test(input.url)})
      ON CONFLICT (key) DO UPDATE SET title = EXCLUDED.title, description = COALESCE(EXCLUDED.description, fhg_media.description), brands = EXCLUDED.brands, category = COALESCE(EXCLUDED.category, fhg_media.category), published = true, hidden = false, updated_at = now()`
    return added ? `Added: ${title}` : 'Saved'
  })
}

/** Takes down something that was added in this admin. Items from brand sites can only be hidden. */
export async function removeAddedAction(key: string): Promise<Result> {
  return run(async () => {
    const n = await getPrisma().$executeRaw`DELETE FROM fhg_media WHERE key = ${key} AND source = 'manual'`
    if (!n) throw new UserError('This came from a brand site or YouTube. Hide it instead.')
    return 'Removed from the library'
  })
}

export async function saveAlbumAction(input: { slug: string; title: string; brand: string; description: string; cover: string; eventId: string; date: string; venue: string; city: string; photographer: string; downloads: boolean; hidden: boolean; featured: boolean }): Promise<Result> {
  return run(async () => {
    const title = str(input.title, 160)
    if (!title) throw new UserError('Name the album')
    if (!isOwner(input.brand)) throw new UserError('Pick a brand')
    const slug = /^[a-z0-9-]{1,90}$/.test(input.slug) ? input.slug : slugify(title)
    if (slug === 'albums') throw new UserError('Pick a different name')
    const date = /^\d{4}-\d{2}-\d{2}$/.test(input.date) ? input.date : null
    await getPrisma().$executeRaw`
      INSERT INTO fhg_albums (slug, title, brand, description, cover_url, event_id, event_date, venue, city, photographer, downloads, hidden, featured)
      VALUES (${slug}, ${title}, ${input.brand}, ${str(input.description, 1000) || null}, ${safeUrl(input.cover)}, ${str(input.eventId, 80) || null}, ${date}::date, ${str(input.venue, 160) || null}, ${str(input.city, 80) || null}, ${str(input.photographer, 120) || null},
        ${input.downloads === true}, ${input.hidden === true}, ${input.featured === true})
      ON CONFLICT (slug) DO UPDATE SET title = EXCLUDED.title, brand = EXCLUDED.brand, description = EXCLUDED.description, cover_url = EXCLUDED.cover_url, event_id = EXCLUDED.event_id, event_date = EXCLUDED.event_date, venue = EXCLUDED.venue,
        city = EXCLUDED.city, photographer = EXCLUDED.photographer, downloads = EXCLUDED.downloads, hidden = EXCLUDED.hidden, featured = EXCLUDED.featured, updated_at = now()`
    return 'Album saved'
  })
}

export async function orderAlbumsAction(slugs: string[]): Promise<Result> {
  return run(async () => {
    const list = slugs.filter((s) => /^[a-z0-9-]{1,90}$/.test(s)).slice(0, 500)
    if (!list.length) throw new UserError('Nothing to order')
    await getPrisma().$executeRaw(Prisma.sql`INSERT INTO fhg_albums (slug, sort_order) VALUES ${Prisma.join(list.map((s, n) => Prisma.sql`(${s}, ${n - 1000})`))} ON CONFLICT (slug) DO UPDATE SET sort_order = EXCLUDED.sort_order, updated_at = now()`)
    return 'Order saved'
  })
}

export async function updateInquiryAction(id: string, status: string, notes: string): Promise<Result> {
  return run(async () => {
    if (!(INQUIRY_STATUSES as readonly string[]).includes(status)) throw new UserError('Pick a status')
    await updateInquiry(String(id), status as InquiryStatus, str(notes, 4000) || null)
    return 'Saved'
  })
}

export async function syncNowAction(): Promise<Result> {
  return run(async () => {
    const r = await syncYoutubeSources()
    await retrySubscribers()
    if (r.errors.length) throw new UserError(r.errors.join('. ').slice(0, 300))
    return `${r.added} new ${r.added === 1 ? 'video' : 'videos'} from YouTube${r.removed ? `, ${r.removed} taken down` : ''}`
  })
}

/** One brand's page: wording, logo, cover, preview video, visibility, socials. */
export async function saveBrandAction(slug: string, o: NonNullable<FhgSettings['brands'][keyof FhgSettings['brands']]>): Promise<Result> {
  if (!FHG_BRANDS.some((b) => b.slug === slug)) return { ok: false, message: 'Pick a brand' }
  return saveSettingsAction({ brands: { [slug]: o } })
}
