import type { MetadataRoute } from 'next'
import { headers } from 'next/headers'
import { isUpcoming } from '@/lib/calendar'
import { listPublicEvents } from '@/lib/tickets/catalog'
import { fhgSitemapPaths } from '@/lib/fhg/seo'
import { FHG_MOVED, MAIN_ORIGIN, brandOrigin, BRAND_SITES, brandDomains, siteForHost, SITE_PAGES } from '@/lib/brands/domains'

const BASE = MAIN_ORIGIN

/** Each domain lists only its own pages. Brand pages move to their brand domain once it is set up. */
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const domains = brandDomains()
  const site = siteForHost((await headers()).get('host'), domains)
  if (site) {
    const origin = brandOrigin(site, domains)!
    const extra = site === '/fiftyhospitality' ? (await fhgSitemapPaths()).map((p) => ({ url: `${origin}/${p.path}`, lastModified: p.date ? new Date(p.date) : new Date(), changeFrequency: 'weekly' as const, priority: 0.6 })) : []
    return [...SITE_PAGES[site].filter((page) => site !== '/fiftyhospitality' || !FHG_MOVED[`/${page}`]).map((page) => ({ url: page ? `${origin}/${page}` : origin, lastModified: new Date(), changeFrequency: 'weekly' as const, priority: page ? 0.7 : 1 })), ...extra]
  }
  const moved = BRAND_SITES.filter((s) => brandOrigin(s, domains))
  return [...lovenrnbPages(), ...await eventPages()].filter((entry) => !moved.some((s) => new URL(entry.url).pathname.startsWith(s)))
}

/** Every upcoming event on sale, so a new one is listed as soon as it is published. */
async function eventPages(): Promise<MetadataRoute.Sitemap> {
  const now = new Date()
  const events = await listPublicEvents().catch(() => [])
  return events
    .filter((event) => !event.isSample && isUpcoming(event, now))
    .map((event) => ({ url: `${BASE}/e/${event.slug}`, lastModified: now, changeFrequency: 'daily' as const, priority: 0.9 }))
}

function lovenrnbPages(): MetadataRoute.Sitemap {
  return [
    { url: BASE, lastModified: new Date(), changeFrequency: 'weekly', priority: 1 },
    { url: `${BASE}/events`, lastModified: new Date(), changeFrequency: 'weekly', priority: 0.9 },
    { url: `${BASE}/calendar`, lastModified: new Date(), changeFrequency: 'daily', priority: 0.8 },
    { url: `${BASE}/valentines`, lastModified: new Date(), changeFrequency: 'weekly', priority: 0.9 },
    { url: `${BASE}/live`, lastModified: new Date(), changeFrequency: 'weekly', priority: 0.9 },
    { url: `${BASE}/live/new-orleans`, lastModified: new Date(), changeFrequency: 'weekly', priority: 0.9 },
    { url: `${BASE}/live/austin`, lastModified: new Date(), changeFrequency: 'weekly', priority: 0.9 },
    { url: `${BASE}/live/houston`, lastModified: new Date(), changeFrequency: 'weekly', priority: 0.9 },
    { url: `${BASE}/live/philadelphia`, lastModified: new Date(), changeFrequency: 'weekly', priority: 0.9 },
    { url: `${BASE}/live/sxsw`, lastModified: new Date(), changeFrequency: 'weekly', priority: 0.9 },
    { url: `${BASE}/fest`, lastModified: new Date(), changeFrequency: 'weekly', priority: 0.8 },
    { url: `${BASE}/shop`, lastModified: new Date(), changeFrequency: 'daily', priority: 0.8 },
    { url: `${BASE}/about`, lastModified: new Date(), changeFrequency: 'monthly', priority: 0.7 },
    { url: `${BASE}/recaps`, lastModified: new Date(), changeFrequency: 'monthly', priority: 0.7 },
    { url: `${BASE}/partnerships`, lastModified: new Date(), changeFrequency: 'monthly', priority: 0.6 },
    { url: `${BASE}/faq`, lastModified: new Date(), changeFrequency: 'monthly', priority: 0.5 },
    { url: `${BASE}/privacy`, lastModified: new Date(), changeFrequency: 'yearly', priority: 0.3 },
    { url: `${BASE}/terms`, lastModified: new Date(), changeFrequency: 'yearly', priority: 0.3 },
    { url: `${BASE}/offthewall`, lastModified: new Date(), changeFrequency: 'weekly', priority: 0.8 },
    { url: `${BASE}/offthewall/events`, lastModified: new Date(), changeFrequency: 'weekly', priority: 0.8 },
    { url: `${BASE}/offthewall/recap`, lastModified: new Date(), changeFrequency: 'monthly', priority: 0.7 },
    ...(['/closequarterz', '/djeze', '/djeze/djeze-and-friends'] as const).map((path) => ({ url: `${BASE}${path}`, lastModified: new Date(), changeFrequency: 'weekly' as const, priority: 0.7 })),
  ]
}
