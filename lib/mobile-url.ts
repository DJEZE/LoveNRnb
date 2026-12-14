/** The bare lovenrnb.com host redirects (307) to www, and iOS drops the Authorization header on that redirect. */
export function withWww(host: string): string {
  return host.toLowerCase() === 'lovenrnb.com' ? 'www.lovenrnb.com' : host
}

/** Canonical production origin for URLs the app must load. Never a request-derived or relative URL. */
export function publicOrigin(): string {
  const raw = process.env.NEXT_PUBLIC_SITE_URL?.trim()
  if (raw) {
    try {
      const url = new URL(raw)
      if (url.hostname !== 'localhost' && !url.hostname.endsWith('.vercel.app')) return `https://${withWww(url.host)}`
    } catch {
      // fall through to the default
    }
  }
  return 'https://www.lovenrnb.com'
}

/** Relative paths and protocol-relative or http URLs become absolute https URLs. Null stays null. */
export function absoluteUrl(value: string | null | undefined, origin = publicOrigin()): string | null {
  const v = value?.trim()
  if (!v) return null
  if (v.startsWith('https://')) return v
  if (v.startsWith('http://')) return `https://${v.slice(7)}`
  if (v.startsWith('//')) return `https:${v}`
  if (v.startsWith('data:') || v.startsWith('blob:')) return null
  return `${origin}${v.startsWith('/') ? '' : '/'}${v}`
}
