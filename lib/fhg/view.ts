import type { OwnerSlug } from './brands'
import { ownerName, VIDEO_CATEGORY_LABEL } from './brands'
import type { Album, MediaItem } from './library'

/** The small version of a photo or video that is sent to the browser. */
export const PAGE_SIZE = 24
export type Photo = { key: string; src: string; w: number | null; h: number | null; alt: string; title: string; brand: string; where: string; credit: string | null; album: string | null; download: boolean }
export type Video = { key: string; slug: string; youtubeId: string | null; file: string | null; thumb: string | null; title: string; description: string | null; brand: string; brands: OwnerSlug[]; label: string | null; isShort: boolean; date: string | null }

/** "2026-11-21" → "November 21, 2026" */
export function longDate(d: string | null): string | null {
  return d ? new Intl.DateTimeFormat('en-US', { timeZone: 'UTC', month: 'long', day: 'numeric', year: 'numeric' }).format(new Date(`${d.slice(0, 10)}T12:00:00Z`)) : null
}
export function toPhoto(i: MediaItem, albums: Album[]): Photo {
  const a = albums.find((x) => i.albums.includes(x.slug))
  return {
    key: i.key, src: i.src!, w: i.width, h: i.height, alt: i.alt, title: i.title, brand: i.brands.map(ownerName).join(' x '),
    where: [longDate(i.date), i.venue, i.city].filter(Boolean).join(' · '), credit: i.photographer, album: a?.slug ?? null, download: a?.downloads ?? false,
  }
}
export function toVideo(i: MediaItem): Video {
  return {
    key: i.key, slug: i.slug, youtubeId: i.youtubeId, file: i.youtubeId ? null : i.src, thumb: i.thumb, title: i.title, description: i.description, brand: i.brands.map(ownerName).join(' x '), brands: i.brands,
    label: i.category ? VIDEO_CATEGORY_LABEL[i.category] : null, isShort: i.isShort, date: longDate(i.date),
  }
}
