/**
 * First-party cookies that help Meta match a visitor, shared by the browser and the server. No contact details.
 *  - lnr_fbc: the latest Facebook ad click, in Meta's fbc format. Used when Meta's own _fbc cookie is missing.
 *  - lnr_vid: a random ID for this browser. Only its SHA-256 is ever sent to Meta (external_id).
 */
export const CLICK_COOKIE = 'lnr_fbc'
export const CLICK_COOKIE_DAYS = 90
export const VISITOR_COOKIE = 'lnr_vid'
export const VISITOR_COOKIE_DAYS = 365

const FBCLID = /^[A-Za-z0-9_-]{1,450}$/
const VISITOR_ID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/
const SHA256_HEX = /^[0-9a-f]{64}$/

export function isVisitorId(value: unknown): value is string {
  return typeof value === 'string' && VISITOR_ID.test(value)
}

/** The only shape an external_id may have here: lowercase SHA-256, never a raw ID. */
export function isHashedId(value: unknown): value is string {
  return typeof value === 'string' && SHA256_HEX.test(value)
}

/** The click cookie to write after a landing. Null when there is no click, or it is the one already saved. */
export function nextClickCookie(search: string, current: string | null | undefined, now: number): string | null {
  const fbclid = new URLSearchParams(search).get('fbclid') ?? ''
  if (!FBCLID.test(fbclid) || current?.split('.').slice(3).join('.') === fbclid) return null
  return `fb.1.${now}.${fbclid}`
}

/** Lowercase SHA-256 in the browser. Null where the browser can't hash (then nothing is sent). */
export async function browserSha256(value: string): Promise<string | null> {
  try {
    const bytes = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(value))
    return Array.from(new Uint8Array(bytes), (b) => b.toString(16).padStart(2, '0')).join('')
  } catch {
    return null
  }
}
