import type { Metadata } from 'next'
import { brandDomains, brandOrigin } from '@/lib/brands/domains'
import { FHG_BASE } from './brands'
import { loadSettings, siteBrands } from './settings'
import { loadPublicLibrary } from './store'
import { toPhoto, toVideo } from './view'
import type { MediaItem } from './library'

export const FHG_NAME = 'Fifty Hospitality Group'
/** https://fiftyhospitality.com, or the LoveNRnB address when no domain is set. */
export const fhgOrigin = () => brandOrigin('/fiftyhospitality', brandDomains()) ?? `https://www.lovenrnb.com${FHG_BASE}`
export const fhgUrl = (path: string) => `${fhgOrigin()}${path === '/' ? '' : path}`
export const absolute = (src: string) => (src.startsWith('/') ? `${new URL(fhgOrigin()).origin}${src}` : src)

export async function loadSite() {
  const settings = await loadSettings()
  const [brands, library] = [siteBrands(settings), await loadPublicLibrary(settings)]
  return {
    settings, brands, items: library.items, albums: library.albums,
    names: brands.map((b) => ({ slug: b.slug, name: b.name })),
    photos: (list: MediaItem[]) => list.map((p) => toPhoto(p, library.albums)), videos: (list: MediaItem[]) => list.map(toVideo),
  }
}

/** Title, description, share picture and canonical address for one page. */
export function pageMeta(m: { title: string; description: string; path: string; image?: string | null; absoluteTitle?: boolean }): Metadata {
  const url = fhgUrl(m.path), image = absolute(m.image ?? '/images/brands/5ifty-og.png')
  return {
    title: m.absoluteTitle ? { absolute: m.title } : m.title, description: m.description, alternates: { canonical: url },
    openGraph: { type: 'website', siteName: FHG_NAME, url, title: m.title, description: m.description, images: [{ url: image }] },
    twitter: { card: 'summary_large_image', title: m.title, description: m.description, images: [image] },
  }
}
