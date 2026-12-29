/**
 * Brand domains, all served by this one app. Set in Vercel as BRAND_DOMAINS (JSON, host → site folder):
 *   {"offthewallexp.com":"/offthewall","www.offthewallexp.com":"/offthewall",
 *    "closequarterz.com":"/closequarterz","www.closequarterz.com":"/closequarterz",
 *    "fiftyhospitality.com":"/fiftyhospitality","www.fiftyhospitality.com":"/fiftyhospitality",
 *    "djeze.com":"/djeze","www.djeze.com":"/djeze"}
 * The FIRST host listed for a site is its canonical address. Domains in OWNED work without the setting.
 */

export const BRAND_SITES = ['/offthewall', '/closequarterz', '/fiftyhospitality', '/djeze'] as const
export type BrandSite = (typeof BRAND_SITES)[number]

/** The ticketing site. Checkout, accounts and passes always live here. */
export const MAIN_ORIGIN = 'https://www.lovenrnb.com'

/** Shared paths every domain serves as-is (APIs, framework files, SEO files). */
const PASS_THROUGH = /^\/(api|_next|_vercel|robots\.txt|sitemap\.xml|favicon\.ico|icon|apple-icon|manifest\.webmanifest|monitoring)(\/|$|\.)/
/** Each brand site's own top-level pages. Anything else on a brand domain goes to lovenrnb.com (checkout, account, …). */
export const SITE_PAGES: Record<BrandSite, string[]> = {
  '/offthewall': ['', 'events', 'recap'],
  '/closequarterz': ['', 'about', 'artists', 'discover', 'dj-sets', 'partnerships', 'sessions', 'upcoming'],
  '/fiftyhospitality': ['', 'brands', 'calendar', 'gallery', 'videos', 'about', 'partnerships', 'vip', 'guestlist', 'join', 'recaps'],
  '/djeze': ['', 'about', 'contact', 'djeze-and-friends', 'events', 'music', 'portfolio', 'press', 'journal'],
}

/** Fifty Hospitality pages that were renamed. Old links keep working. `next.config` does the same for /fiftyhospitality/… */
export const FHG_MOVED: Record<string, string> = { '/events': '/calendar', '/videos': '/recaps', '/contact': '/partnerships' }

export function parseBrandDomains(raw: string | undefined): Record<string, BrandSite> {
  if (!raw) return {}
  try {
    const parsed = JSON.parse(raw) as Record<string, unknown>
    const out: Record<string, BrandSite> = {}
    for (const [host, site] of Object.entries(parsed)) {
      if (typeof site === 'string' && (BRAND_SITES as readonly string[]).includes(site)) out[host.toLowerCase()] = site as BrandSite
    }
    return out
  } catch {
    return {}
  }
}

/** Domains already bought and connected in Vercel. BRAND_DOMAINS adds to these. */
const OWNED: Record<string, BrandSite> = {
  'fiftyhospitality.com': '/fiftyhospitality',
  'www.fiftyhospitality.com': '/fiftyhospitality',
}
export const brandDomains = (): Record<string, BrandSite> => ({ ...OWNED, ...parseBrandDomains(process.env.BRAND_DOMAINS) })

/** https://<first host listed for this site>, or null when the site has no domain yet. */
export function brandOrigin(site: BrandSite, domains: Record<string, BrandSite>): string | null {
  const host = Object.keys(domains).find((h) => domains[h] === site)
  return host ? `https://${host}` : null
}

/** Canonical setting for a brand's layout. With its own domain, middleware sends the canonical header instead. */
export function brandAlternates(site: BrandSite): { canonical: string } | null {
  return brandOrigin(site, brandDomains()) ? null : { canonical: './' }
}

function siteForPath(pathname: string): BrandSite | null {
  return BRAND_SITES.find((s) => pathname === s || pathname.startsWith(`${s}/`)) ?? null
}

export type BrandRoute =
  | { kind: 'rewrite'; path: string; canonical: string }
  | { kind: 'redirect'; url: string }
  | { kind: 'canonical'; canonical: string }
  | null

/**
 * What to do with a request. Brand domain + brand page → rewrite (the address bar keeps the brand domain).
 * Brand domain + checkout/account/etc → redirect to lovenrnb.com. lovenrnb.com/<brand>/… keeps working,
 * with a canonical link to the brand domain so search engines don't see duplicates.
 */
export function brandRoute(host: string | null, pathname: string, search: string, domains: Record<string, BrandSite>): BrandRoute {
  const h = (host ?? '').toLowerCase().split(':')[0]
  const site = domains[h]
  if (site) {
    if (PASS_THROUGH.test(pathname)) return null
    const origin = brandOrigin(site, domains)!
    const already = siteForPath(pathname)
    if (already === site) {
      const rest = pathname.slice(site.length) || '/'
      return { kind: 'canonical', canonical: `${origin}${rest}` }
    }
    const clean = pathname.length > 1 ? pathname.replace(/\/$/, '') : pathname
    if (site === '/fiftyhospitality' && FHG_MOVED[clean]) return { kind: 'redirect', url: `${origin}${FHG_MOVED[clean]}${search}` }
    const first = clean.split('/')[1] ?? ''
    // FIFTY FRIDAYS booking is served here too. Its staff portal needs LoveNRnB sign-in, so that stays on lovenrnb.com.
    if (site === '/fiftyhospitality' && first === 'fiftyfridays' && !/^\/fiftyfridays\/team(\/|$)/.test(clean)) return { kind: 'canonical', canonical: `${origin}/fiftyfridays` }
    if (already || !SITE_PAGES[site].includes(first)) return { kind: 'redirect', url: `${MAIN_ORIGIN}${pathname}${search}` }
    return { kind: 'rewrite', path: clean === '/' ? site : `${site}${clean}`, canonical: `${origin}${clean}` }
  }
  if (/^\/fiftyfridays(\/\d{4}-\d{2}-\d{2})?\/?$/.test(pathname)) {
    const origin = brandOrigin('/fiftyhospitality', domains)
    if (origin) return { kind: 'canonical', canonical: `${origin}/fiftyfridays` }
  }
  const owned = siteForPath(pathname)
  if (owned) {
    const origin = brandOrigin(owned, domains)
    if (origin) return { kind: 'canonical', canonical: `${origin}${pathname.slice(owned.length) || '/'}` }
  }
  return null
}

/** For sitemap.xml / robots.txt: which site this host serves (null = LoveNRnB). */
export function siteForHost(host: string | null, domains: Record<string, BrandSite>): BrandSite | null {
  return domains[(host ?? '').toLowerCase().split(':')[0]] ?? null
}
