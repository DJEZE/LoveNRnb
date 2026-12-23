/**
 * Brand tags added to Meta events so one shared pixel can still be split by brand (custom audiences,
 * custom conversions). Plain strings only, never buyer data. Safe in the browser.
 */
export type MetaBrandParams = {
  brand?: string
  brand_id?: string
  source_domain?: string
  event_id?: string
  event_name_custom?: string
  event_city?: string
  event_venue?: string
}

const SITE_DOMAIN: Record<string, string> = {
  fiftyhospitality: 'fiftyhospitality.com', djeze: 'djeze.com', 'djeze-and-friends': 'djeze.com',
  offthewall: 'offthewallexp.com', closequarterz: 'closequarterz.com',
}

/** Where the buyer came from: a brand site (tagged utm_medium=brand_site) or lovenrnb.com. */
export function sourceDomain(utmSource: string | null | undefined, utmMedium: string | null | undefined): string {
  if (utmMedium === 'brand_site' && utmSource) return SITE_DOMAIN[utmSource] ?? utmSource.slice(0, 60)
  return 'lovenrnb.com'
}

export function metaBrandParams(input: {
  hostName?: string | null
  hostSlug?: string | null
  eventId?: string | null
  eventName?: string | null
  city?: string | null
  venue?: string | null
  source?: string | null
}): MetaBrandParams {
  const out: MetaBrandParams = {}
  if (input.hostName) out.brand = input.hostName
  if (input.hostSlug) out.brand_id = input.hostSlug
  if (input.source) out.source_domain = input.source
  if (input.eventId) out.event_id = input.eventId
  if (input.eventName) out.event_name_custom = input.eventName
  if (input.city) out.event_city = input.city
  if (input.venue) out.event_venue = input.venue
  return out
}

/** Browser: the brand site that sent this visitor, kept for the visit so checkout keeps it. */
export function browserSourceDomain(): string {
  if (typeof window === 'undefined') return 'lovenrnb.com'
  try {
    const q = new URLSearchParams(window.location.search)
    const found = q.get('utm_medium') === 'brand_site' ? sourceDomain(q.get('utm_source'), 'brand_site') : null
    if (found) sessionStorage.setItem('lnr_source_domain', found)
    return found ?? sessionStorage.getItem('lnr_source_domain') ?? 'lovenrnb.com'
  } catch {
    return 'lovenrnb.com'
  }
}
