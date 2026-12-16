/**
 * First-party UTM capture. The browser writes the five UTM values to a 30-day cookie on landing
 * (last non-empty UTM visit wins). Checkout reads the cookie on the server, puts the values on the
 * PaymentIntent / Checkout session metadata, and fulfillment writes them to the order.
 */
export const UTM_COOKIE = 'lnr_utm'
export const UTM_COOKIE_DAYS = 30
export const UTM_KEYS = ['utm_source', 'utm_medium', 'utm_campaign', 'utm_content', 'utm_term'] as const
export type UtmKey = (typeof UTM_KEYS)[number]
export type Utm = Partial<Record<UtmKey, string>>

const MAX_LEN = 100

function cleanValue(value: unknown): string {
  if (typeof value !== 'string') return ''
  // Printable characters only, no control characters, capped so metadata and columns stay small.
  return value.replace(/[\u0000-\u001f\u007f]/g, '').trim().slice(0, MAX_LEN)
}

export function sanitizeUtm(input: Record<string, unknown> | null | undefined): Utm {
  const out: Utm = {}
  if (!input) return out
  for (const key of UTM_KEYS) {
    const value = cleanValue(input[key])
    if (value) out[key] = value
  }
  return out
}

export function hasUtm(utm: Utm): boolean {
  return UTM_KEYS.some((key) => Boolean(utm[key]))
}

/** UTM values from a URL query string. */
export function utmFromSearch(search: string): Utm {
  const params = new URLSearchParams(search)
  const raw: Record<string, string> = {}
  for (const key of UTM_KEYS) raw[key] = params.get(key) ?? ''
  return sanitizeUtm(raw)
}

export function encodeUtmCookie(utm: Utm): string {
  return encodeURIComponent(JSON.stringify(sanitizeUtm(utm)))
}

export function decodeUtmCookie(value: string | null | undefined): Utm {
  if (!value) return {}
  try {
    const parsed = JSON.parse(decodeURIComponent(value)) as Record<string, unknown>
    return sanitizeUtm(parsed)
  } catch {
    return {}
  }
}

/** The cookie to write after a landing, or null when this visit carries no UTM (the old cookie stays). */
export function nextUtmCookie(search: string): string | null {
  const utm = utmFromSearch(search)
  return hasUtm(utm) ? encodeUtmCookie(utm) : null
}

/** Stripe metadata entries for the non-empty UTM values. */
export function utmMetadata(utm: Utm | null | undefined): Record<string, string> {
  const out: Record<string, string> = {}
  const clean = sanitizeUtm(utm as Record<string, unknown> | undefined)
  for (const key of UTM_KEYS) if (clean[key]) out[key] = clean[key] as string
  return out
}

export function utmFromMetadata(metadata: Record<string, string | undefined> | null | undefined): Utm {
  return sanitizeUtm(metadata as Record<string, unknown> | undefined)
}
