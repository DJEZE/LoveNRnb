/**
 * Brand domains → brand site folder, set in Vercel as BRAND_DOMAINS (JSON), e.g.
 *   {"djeze.com":"/djeze","www.djeze.com":"/djeze"}
 * Nothing is assumed: with no variable set every domain serves LoveNRnB as today.
 */

const BRAND_PAGES: Record<string, string[]> = {
  '/djeze': ['/', '/about', '/events', '/music', '/portfolio', '/contact', '/djeze-and-friends'],
}

export function parseBrandDomains(raw: string | undefined): Record<string, string> {
  if (!raw) return {}
  try {
    const parsed = JSON.parse(raw) as Record<string, unknown>
    const out: Record<string, string> = {}
    for (const [host, prefix] of Object.entries(parsed)) {
      if (typeof prefix === 'string' && BRAND_PAGES[prefix]) out[host.toLowerCase()] = prefix
    }
    return out
  } catch {
    return {}
  }
}

/** The path to serve, or null to leave the request alone. Only the brand's own pages are rewritten. */
export function brandRewrite(host: string | null, pathname: string, domains: Record<string, string>): string | null {
  if (!host) return null
  const prefix = domains[host.toLowerCase().split(':')[0]]
  if (!prefix) return null
  if (pathname === prefix || pathname.startsWith(`${prefix}/`)) return null
  const clean = pathname.length > 1 ? pathname.replace(/\/$/, '') : pathname
  return BRAND_PAGES[prefix].includes(clean) ? (clean === '/' ? prefix : `${prefix}${clean}`) : null
}
