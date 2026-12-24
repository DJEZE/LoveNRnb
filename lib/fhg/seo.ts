import { loadSite } from './page'

/** Brand, album and video pages for sitemap.xml. */
export async function fhgSitemapPaths(): Promise<{ path: string; date: string | null }[]> {
  const { brands, albums, items } = await loadSite()
  return [
    ...brands.map((b) => ({ path: `brands/${b.slug}`, date: null })), { path: 'gallery/albums', date: null }, { path: 'fiftyfridays', date: null },
    ...albums.map((a) => ({ path: `gallery/${a.slug}`, date: null })), ...items.filter((i) => i.kind === 'video').map((v) => ({ path: `videos/${v.slug}`, date: v.date })),
  ]
}
