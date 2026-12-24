import type { BrandDoc } from '@/lib/brand-doc'
import type { ContentItem } from '@/lib/content/kinds'
import { isOwner, ownerForSite, ownerName, VIDEO_CATEGORIES, type OwnerSlug, type VideoCategory } from './brands'
import { PHOTO_SIZES } from './photo-sizes'
import { FEST_ALBUM, FRIDAYS_FILM, NOT_PHOTOS, SAME_PHOTO, STATIC_ALBUMS } from './static-media'

/**
 * One media library built from every brand website. Photos and videos are never copied: each item keeps the
 * address it already has, and admin changes are stored separately, so hiding something here never touches the
 * brand's own page. Pure functions only (no database), so the rules can be tested.
 */

export type MediaItem = {
  key: string
  kind: 'photo' | 'video'
  /** Where it came from: "OFFTHEWALL page", "Website content", "Close Quarterz YouTube", … */
  source: string
  brands: OwnerSlug[]
  albums: string[]
  src: string | null
  youtubeId: string | null
  thumb: string | null
  width: number | null
  height: number | null
  title: string
  description: string | null
  alt: string
  category: VideoCategory | null
  isShort: boolean
  city: string | null
  venue: string | null
  date: string | null
  photographer: string | null
  featured: boolean
  homepage: boolean
  hidden: boolean
  sort: number
  slug: string
}
export type Album = {
  slug: string; title: string; brand: OwnerSlug; description: string | null; cover: string | null; eventId: string | null
  date: string | null; venue: string | null; city: string | null; photographer: string | null
  downloads: boolean; featured: boolean; hidden: boolean; sort: number; count: number
}
export type Library = { items: MediaItem[]; albums: Album[] }

export type CqRow = { youtubeId: string; title: string; description: string | null; publishedAt: string | null; isShort: boolean; category: string | null; artistName: string | null; isFeatured: boolean; thumbnailUrl: string | null; unreviewed?: boolean }
export type MediaRow = {
  key: string; source: string; kind: string; url: string | null; youtube_id: string | null; thumb_url: string | null; title: string | null; description: string | null; alt: string | null
  brands: string[] | null; albums: string[] | null; category: string | null; city: string | null; venue: string | null; taken_on: string | null; photographer: string | null
  is_short: boolean; hidden: boolean; published: boolean; featured: boolean | null; homepage: boolean | null; sort_order: number | null
}
export type AlbumRow = { slug: string; title: string | null; brand: string | null; description: string | null; cover_url: string | null; event_id: string | null; event_date: string | null; venue: string | null; city: string | null; photographer: string | null; downloads: boolean; hidden: boolean; featured: boolean; sort_order: number | null }
/** Only events that are already public. Anything else is left out before it gets here. */
export type EventFacts = { id: string; name: string; date: string; venue: string; city: string; owner: OwnerSlug | null }
export type Sources = {
  docs: { fest?: BrandDoc | null; offthewall?: BrandDoc | null; live?: BrandDoc | null }
  content: ContentItem[]
  cq: CqRow[]
  cqFallback: readonly string[]
  otwVideos: { id: string; title: string }[]
  /** Real YouTube titles by video id. Used over any label typed on a brand page. */
  titles?: Record<string, string>
  rows: MediaRow[]
  albumRows: AlbumRow[]
  events: Map<string, EventFacts>
}

export const slugify = (s: string) => s.normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/&/g, ' and ').replace(/['’]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 70) || 'untitled'

/** The one address a photo is known by. */
export function photoKey(src: string): string {
  const s = src.trim().replace(/^https:\/\/(www\.)?lovenrnb\.com(?=\/)/, '')
  const clean = s.startsWith('/') ? s.split(/[?#]/)[0] : s.split('#')[0]
  return SAME_PHOTO[clean] ?? clean
}

export function youtubeId(url: string | null | undefined): string | null {
  if (!url) return null
  const s = url.trim()
  if (/^[\w-]{11}$/.test(s)) return s
  try {
    const u = new URL(s)
    const host = u.hostname.replace(/^(www|m|music)\./, '')
    const id = host === 'youtu.be' ? u.pathname.split('/')[1]
      : host === 'youtube.com' || host === 'youtube-nocookie.com' ? u.searchParams.get('v') ?? u.pathname.match(/^\/(?:shorts|embed|live|v)\/([\w-]{11})/)?.[1]
        : null
    return id && /^[\w-]{11}$/.test(id) ? id : null
  } catch { return null }
}
export const videoSlug = (title: string, id: string) => `${slugify(title)}-${id}`
/** The YouTube id is the last 11 characters, so an old link still works after a title change. */
export function findVideo(items: MediaItem[], slug: string): MediaItem | null {
  return items.find((v) => v.kind === 'video' && (v.slug === slug || (v.youtubeId && slug.slice(-11) === v.youtubeId))) ?? null
}

const uniq = <T>(a: T[]) => [...new Set(a)]
const category = (v: string | null | undefined): VideoCategory | null => ((VIDEO_CATEGORIES as readonly string[]).includes(v ?? '') ? (v as VideoCategory) : null)
const dateFrom = (label: string | undefined) => {
  const m = label?.match(/([A-Z][a-z]+ \d{1,2}, 20\d{2})/)
  const d = m ? new Date(`${m[1]} UTC`) : null
  return d && !Number.isNaN(d.getTime()) ? d.toISOString().slice(0, 10) : null
}

type Draft = Partial<MediaItem> & Pick<MediaItem, 'key' | 'kind' | 'source' | 'brands' | 'title'>

export function buildLibrary(s: Sources): Library {
  const items = new Map<string, MediaItem>()
  const albums = new Map<string, Album>()
  let order = 0

  /** Adding the same photo or video again only adds its extra brands and albums. */
  const add = (d: Draft) => {
    const have = items.get(d.key)
    if (have) {
      have.brands = uniq([...have.brands, ...d.brands]); have.albums = uniq([...have.albums, ...(d.albums ?? [])])
      have.category ??= d.category ?? null; have.description ??= d.description ?? null; have.date ??= d.date ?? null; have.city ??= d.city ?? null; have.venue ??= d.venue ?? null
      return
    }
    const size = d.src ? PHOTO_SIZES[d.src] : undefined
    items.set(d.key, {
      albums: [], src: null, youtubeId: null, thumb: null, width: size?.[0] ?? null, height: size?.[1] ?? null, description: null, alt: d.title, category: null, isShort: false,
      city: null, venue: null, date: null, photographer: null, featured: false, homepage: false, hidden: false, sort: ++order, slug: '', ...d,
    })
  }
  const album = (a: Partial<Album> & Pick<Album, 'slug' | 'title' | 'brand'>) => {
    const have = albums.get(a.slug)
    if (have) return
    albums.set(a.slug, { description: null, cover: null, eventId: null, date: null, venue: null, city: null, photographer: null, downloads: false, featured: false, hidden: false, sort: albums.size + 1, count: 0, ...a })
  }
  const photo = (src: string, alt: string, a: Album, source: string, checked = false) => {
    const key = photoKey(src)
    if (!checked && NOT_PHOTOS.some((r) => r.test(key))) return
    add({ key, kind: 'photo', source, brands: [a.brand], albums: [a.slug], src: key, title: a.title, alt: alt || a.title, city: a.city, venue: a.venue, date: a.date })
  }
  const video = (id: string, title: string, brand: OwnerSlug[], source: string, more: Partial<MediaItem> = {}) => add({ key: `yt:${id}`, kind: 'video', source, brands: brand, title, youtubeId: id, ...more })

  // 1. Brand pages edited in Admin → Brand pages.
  for (const b of s.docs.fest?.blocks ?? []) {
    if (!/^(recap|gallery|photos)/.test(b.id) || !b.images?.length) continue
    const date = dateFrom(b.badge ?? b.kicker) ?? FEST_ALBUM.date
    const same = date === FEST_ALBUM.date
    const slug = `lovenrnb-fest-${date.slice(0, 4)}`
    album({ ...FEST_ALBUM, slug, title: `LoveNRnB Fest ${date.slice(0, 4)}`, date, venue: same ? FEST_ALBUM.venue : null })
    for (const i of b.images) photo(i.src, i.alt ?? '', albums.get(slug)!, 'LoveNRnB Fest page')
  }
  for (const b of s.docs.live?.blocks ?? []) {
    if (!/^(recap|gallery|photos)/.test(b.id) || !b.images?.length) continue
    const slug = `lovenrnb-live-${slugify(b.id.replace(/^recap-?/, '') || 'recap')}`
    album({ slug, title: b.title ?? 'LoveNRnB Live', brand: 'lovenrnb', date: dateFrom(b.badge) })
    for (const i of b.images) photo(i.src, i.alt ?? '', albums.get(slug)!, 'LoveNRnB Live page')
  }
  for (const b of s.docs.offthewall?.blocks ?? []) {
    if (!/^(recap|gallery|photos)-/.test(b.id) || !b.images?.length) continue
    const slug = `offthewall-${slugify(b.id.replace(/^recap-/, ''))}`
    album({ slug, title: b.title && !/^past events$/i.test(b.title) ? `OFFTHEWALL: ${b.title}` : 'OFFTHEWALL: Past Events', brand: 'offthewall', description: b.kicker && !/offthewall/i.test(b.kicker) ? b.kicker : null, date: dateFrom(b.badge) })
    for (const [n, i] of b.images.entries()) photo(i.src, i.alt && !/recap \d+$/i.test(i.alt) ? i.alt : `Guests at ${albums.get(slug)!.title}, photo ${n + 1}`, albums.get(slug)!, 'OFFTHEWALL page')
  }

  // 2. Photos written into brand pages' code.
  for (const a of STATIC_ALBUMS) {
    album({ slug: a.slug, title: a.title, brand: a.brand, date: a.date ?? null, venue: a.venue ?? null, city: a.city ?? null, description: a.description ?? null })
    for (const p of a.photos) photo(p.src, p.alt, albums.get(a.slug)!, `${ownerName(a.brand)} page`)
  }

  // 3. Admin → Website content. Published items only; flyers, announcements and press never become photography.
  for (const c of s.content) {
    if (!c.published) continue
    const brands = uniq(c.sites.map(ownerForSite).filter((x): x is OwnerSlug => !!x))
    const ev = c.eventId ? s.events.get(c.eventId) : undefined
    if (ev?.owner && !brands.includes(ev.owner)) brands.unshift(ev.owner)
    if (brands.length === 0) continue
    const facts = { date: ev?.date ?? null, venue: ev?.venue ?? null, city: ev?.city ?? null }
    if (!['recap', 'gallery', 'video', 'artist_session', 'dj_session'].includes(c.kind)) continue
    if (c.imageUrls.length) {
      const slug = `${slugify(c.title)}-${slugify(c.id).slice(0, 8)}`
      album({ slug, title: c.title, brand: ev?.owner ?? brands[0], description: c.summary, eventId: ev ? c.eventId : null, ...facts })
      for (const [n, src] of c.imageUrls.entries()) {
        photo(src, `${c.title}, photo ${n + 1}`, albums.get(slug)!, 'Website content')
        const it = items.get(photoKey(src)); if (it) it.brands = uniq([...it.brands, ...brands])
      }
    }
    const id = youtubeId(c.videoUrl)
    if (id) {
      const cat = c.kind === 'artist_session' ? 'artist_session' : c.kind === 'dj_session' ? 'dj_set' : c.kind === 'recap' ? 'event_recap' : null
      video(id, c.title, brands, 'Website content', { description: c.summary, category: cat, isShort: /\/shorts\//.test(c.videoUrl ?? ''), ...facts, date: facts.date ?? (c.publishedAt ? new Date(c.publishedAt).toISOString().slice(0, 10) : null) })
    }
  }

  // 4. YouTube: Close Quarterz (synced daily), OFFTHEWALL page, and the 5IFTY Fridays film.
  for (const v of s.cq) {
    video(v.youtubeId, v.title, ['closequarterz'], 'Close Quarterz YouTube', {
      description: v.description, category: v.category === 'dj_session' ? 'dj_set' : 'artist_session', isShort: v.isShort, date: v.publishedAt?.slice(0, 10) ?? null, featured: v.isFeatured,
    })
  }
  if (!s.cq.some((v) => !v.unreviewed)) for (const [n, id] of s.cqFallback.entries()) video(id, `Close Quarterz Session ${n + 1}`, ['closequarterz'], 'Close Quarterz page', { category: 'artist_session' })
  for (const v of s.otwVideos) video(v.id, `OFFTHEWALL: ${v.title}`, ['offthewall'], 'OFFTHEWALL page', { category: 'event_recap' })
  add({
    key: `file:${FRIDAYS_FILM.file}`, kind: 'video', source: '5IFTY Fridays page', brands: ['fifty-fridays'], title: FRIDAYS_FILM.title, src: FRIDAYS_FILM.file, thumb: FRIDAYS_FILM.poster,
    width: 1080, height: 1920, isShort: true, category: 'event_recap', venue: 'Supreme', city: 'Houston', albums: ['fifty-fridays-at-supreme'],
  })

  for (const i of items.values()) if (i.youtubeId && s.titles?.[i.youtubeId]) { if (i.alt === i.title) i.alt = s.titles[i.youtubeId]; i.title = s.titles[i.youtubeId] }
  // The CARRO live session leads the videos until an admin features something else.
  const carro = pickCarro([...items.values()].filter((i) => i.kind === 'video' && i.brands.includes('closequarterz')))
  if (carro) {
    const chosen = s.rows.some((r) => r.kind === 'video' && r.featured && !r.hidden && r.key !== carro.key)
    for (const i of items.values()) if (i.kind === 'video') i.featured = !chosen && i === carro
  }

  // 5. Albums and items the admin added or changed here.
  for (const r of s.albumRows) {
    if (!albums.has(r.slug)) {
      if (!r.title || !isOwner(r.brand)) continue
      album({ slug: r.slug, title: r.title, brand: r.brand })
    }
    const a = albums.get(r.slug)!
    const ev = r.event_id ? s.events.get(r.event_id) : undefined
    Object.assign(a, {
      title: r.title ?? a.title, brand: isOwner(r.brand) ? r.brand : a.brand, description: r.description ?? a.description, cover: r.cover_url ?? a.cover, eventId: ev ? r.event_id : a.eventId,
      date: r.event_date ?? ev?.date ?? a.date, venue: r.venue ?? ev?.venue ?? a.venue, city: r.city ?? ev?.city ?? a.city, photographer: r.photographer ?? a.photographer,
      downloads: r.downloads, hidden: r.hidden, featured: r.featured, sort: r.sort_order ?? a.sort,
    })
  }
  for (const r of s.rows) {
    const owners = (r.brands ?? []).filter(isOwner)
    if (r.source !== 'override' && !items.has(r.key)) {
      if (!r.published || owners.length === 0) continue
      if (r.kind === 'photo' && r.url) add({ key: r.key, kind: 'photo', source: 'Added here', brands: owners, albums: r.albums ?? [], src: r.url, title: r.title ?? ownerName(owners[0]), alt: r.alt ?? r.title ?? `${ownerName(owners[0])} photo` })
      else if (r.kind === 'video' && (r.youtube_id || r.url)) add({ key: r.key, kind: 'video', source: r.source === 'youtube' ? 'YouTube channel' : 'Added here', brands: owners, albums: r.albums ?? [], src: r.youtube_id ? null : r.url, youtubeId: r.youtube_id, title: r.title ?? 'Untitled video' })
      else continue
    }
    const i = items.get(r.key)
    if (!i) continue
    Object.assign(i, {
      brands: owners.length ? owners : i.brands, albums: r.albums ?? i.albums, title: r.title ?? i.title, description: r.description ?? i.description, alt: r.alt ?? i.alt, thumb: r.thumb_url ?? i.thumb,
      category: category(r.category) ?? i.category, city: r.city ?? i.city, venue: r.venue ?? i.venue, date: r.taken_on ?? i.date, photographer: r.photographer ?? i.photographer,
      isShort: r.is_short || i.isShort, featured: r.featured ?? i.featured, homepage: r.homepage ?? i.homepage, hidden: r.hidden, sort: r.sort_order ?? i.sort,
    })
  }

  // Details a photo doesn't have itself come from its album.
  const list = [...items.values()]
  for (const i of list) {
    const a = i.albums.map((x) => albums.get(x)).find(Boolean)
    if (a) { i.city ??= a.city; i.venue ??= a.venue; i.date ??= a.date; i.photographer ??= a.photographer; if (i.kind === 'photo' && i.title !== a.title && !s.rows.some((r) => r.key === i.key && r.title)) i.title = a.title }
    i.slug = i.kind === 'video' ? (i.youtubeId ? videoSlug(i.title, i.youtubeId) : slugify(i.title)) : ''
  }
  list.sort((a, b) => a.sort - b.sort)
  return { items: list, albums: [...albums.values()].map((a) => finishAlbum(a, list)).sort((a, b) => a.sort - b.sort) }
}

function finishAlbum(a: Album, items: MediaItem[]): Album {
  const photos = items.filter((i) => i.kind === 'photo' && !i.hidden && i.albums.includes(a.slug))
  return { ...a, count: photos.length, cover: a.cover ?? (photos.find((p) => p.featured) ?? photos.find((p) => (p.width ?? 0) > (p.height ?? 1)) ?? photos[0])?.src ?? null }
}

/** What visitors may see: nothing hidden, nothing from a hidden brand, no empty albums. */
export function publicLibrary(lib: Library, hiddenBrands: string[] = []): Library {
  const off = new Set(hiddenBrands)
  const albums = lib.albums.filter((a) => !a.hidden && a.count > 0 && !off.has(a.brand))
  const open = new Set(albums.map((a) => a.slug))
  const known = new Set(lib.albums.map((a) => a.slug))
  const items = lib.items.flatMap((i) => {
    const brands = i.brands.filter((b) => !off.has(b))
    if (i.hidden || brands.length === 0) return []
    const inAlbums = i.albums.filter((a) => open.has(a))
    // A photo whose albums are all hidden is hidden too.
    if (i.kind === 'photo' && i.albums.some((a) => known.has(a)) && inAlbums.length === 0) return []
    return [{ ...i, brands, albums: inAlbums }]
  })
  return { items, albums }
}

export type PhotoFilter = { brand?: string | null; city?: string | null; year?: string | null; album?: string | null }
export const photosOf = (items: MediaItem[], f: PhotoFilter = {}) => items.filter((i) => i.kind === 'photo'
  && (!f.brand || i.brands.includes(f.brand as OwnerSlug)) && (!f.city || i.city === f.city) && (!f.year || i.date?.startsWith(f.year)) && (!f.album || i.albums.includes(f.album)))

/** Mixes brands so one event never fills the first screen. */
export function interleave(items: MediaItem[]): MediaItem[] {
  const groups = new Map<string, MediaItem[]>()
  for (const i of items) { const k = i.albums[0] ?? i.brands[0]; groups.set(k, [...(groups.get(k) ?? []), i]) }
  const out: MediaItem[] = []
  for (let n = 0; out.length < items.length; n++) for (const g of groups.values()) if (g[n]) out.push(g[n])
  return out
}

/** Admin picks first, then the strongest known shots, then everything else. Never the same photo twice. */
export function homepagePhotos(items: MediaItem[], preferred: string[], count: number): MediaItem[] {
  const photos = items.filter((i) => i.kind === 'photo')
  const picked = photos.filter((p) => p.homepage)
  const best = preferred.map((k) => photos.find((p) => p.key === k)).filter((x): x is MediaItem => !!x)
  return uniq([...picked, ...(picked.length >= count ? [] : best), ...interleave(photos)]).slice(0, count)
}

const newest = (a: MediaItem, b: MediaItem) => (b.date ?? '').localeCompare(a.date ?? '') || a.sort - b.sort
/** Rows on the Videos page. Empty rows are left out. */
export function videoCollections(items: MediaItem[], brands: readonly { slug: string; name: string }[]): { key: string; title: string; videos: MediaItem[] }[] {
  const v = items.filter((i) => i.kind === 'video')
  const rows = [
    { key: 'featured', title: 'Featured', videos: v.filter((x) => x.featured) },
    { key: 'latest', title: 'Latest Releases', videos: v.filter((x) => x.date).sort(newest).slice(0, 12) },
    ...brands.map((b) => ({ key: b.slug, title: b.name, videos: v.filter((x) => x.brands.includes(b.slug as OwnerSlug)).sort(newest) })),
    { key: 'festival-recaps', title: 'Festival Recaps', videos: v.filter((x) => x.category === 'festival_recap') },
    { key: 'artist-sessions', title: 'Artist Sessions', videos: v.filter((x) => x.category === 'artist_session').sort(newest) },
    { key: 'dj-sets', title: 'DJ Sets', videos: v.filter((x) => x.category === 'dj_set').sort(newest) },
    { key: 'behind-the-scenes', title: 'Behind The Scenes', videos: v.filter((x) => x.category === 'behind_the_scenes') },
  ]
  return rows.filter((r) => r.videos.length > 0)
}
/** The big video at the top: an admin's pick, else the newest full-length one, else whatever there is. */
const pickCarro = (v: MediaItem[]): MediaItem | null => {
  const score = (i: MediaItem) => (i.isShort ? 0 : 2) + (/\blive\b/i.test(i.title) ? 1 : 0)
  return v.filter((i) => /\bcarro\b/i.test(i.title)).sort((a, b) => score(b) - score(a) || newest(a, b))[0] ?? null
}
export function leadVideo(items: MediaItem[]): MediaItem | null {
  const v = items.filter((i) => i.kind === 'video')
  return v.find((x) => x.featured && !x.isShort) ?? [...v].filter((x) => !x.isShort).sort(newest)[0] ?? v[0] ?? null
}
