import crypto from 'node:crypto'
import { sanitizeMetaClickId, type MetaMatchInput } from './events'
import { zipLocation } from './zip-location'
import { CLICK_COOKIE, VISITOR_COOKIE, isVisitorId } from './visitor'

/** Server-side match values for the Conversions API: normalize to Meta's rules, then SHA-256. */

export function sha256(value: string): string {
  return crypto.createHash('sha256').update(value).digest('hex')
}

const US_STATES = new Map(('alabama:al,alaska:ak,arizona:az,arkansas:ar,california:ca,colorado:co,connecticut:ct,delaware:de,districtofcolumbia:dc,'
  + 'florida:fl,georgia:ga,hawaii:hi,idaho:id,illinois:il,indiana:in,iowa:ia,kansas:ks,kentucky:ky,louisiana:la,maine:me,maryland:md,'
  + 'massachusetts:ma,michigan:mi,minnesota:mn,mississippi:ms,missouri:mo,montana:mt,nebraska:ne,nevada:nv,newhampshire:nh,newjersey:nj,'
  + 'newmexico:nm,newyork:ny,northcarolina:nc,northdakota:nd,ohio:oh,oklahoma:ok,oregon:or,pennsylvania:pa,puertorico:pr,rhodeisland:ri,'
  + 'southcarolina:sc,southdakota:sd,tennessee:tn,texas:tx,utah:ut,vermont:vt,virginia:va,washington:wa,westvirginia:wv,wisconsin:wi,wyoming:wy')
  .split(',').map((pair) => pair.split(':') as [string, string]))

/** "New Orleans" → "neworleans", "St. Louis" → "stlouis". Accented letters stay, as Meta asks. */
export function normalizeCity(value: string | null | undefined): string | null {
  return (value ?? '').normalize('NFC').toLowerCase().replace(/[^\p{L}\p{N}]/gu, '') || null
}

export function normalizeCountry(value: string | null | undefined): string | null {
  const code = (value ?? '').trim().toLowerCase()
  return /^[a-z]{2}$/.test(code) ? code : null
}

/** "TX", "Tx." and "Texas" → "tx". Anything that isn't a 2-letter code or a US state name is dropped. */
export function normalizeState(value: string | null | undefined): string | null {
  const letters = (value ?? '').toLowerCase().replace(/[^a-z]/g, '')
  return /^[a-z]{2}$/.test(letters) ? letters : US_STATES.get(letters) ?? null
}

/** US (or no country given): the first 5 digits. Elsewhere: lowercase with no spaces or dashes. */
export function normalizeZip(value: string | null | undefined, country?: string | null): string | null {
  const zip = (value ?? '').trim().toLowerCase().replace(/[\s-]/g, '')
  if ((normalizeCountry(country) ?? 'us') === 'us') return /^\d{5}/.exec(zip)?.[0] ?? null
  return /^[a-z0-9]{2,12}$/.test(zip) ? zip : null
}

/** A saved date of birth as YYYYMMDD. Nothing for anyone under 18, or a date that can't be right. */
export function normalizeBirthday(birthday: Date | null | undefined, now = new Date()): string | null {
  if (!birthday || Number.isNaN(birthday.getTime()) || birthday.getUTCFullYear() < 1900) return null
  const adult = new Date(birthday)
  adult.setUTCFullYear(adult.getUTCFullYear() + 18)
  return adult <= now ? birthday.toISOString().slice(0, 10).replace(/-/g, '') : null
}

export type BuyerLocation = { city?: string | null; state?: string | null; zip?: string | null; country?: string | null }

/** Hashed zp, ct, st and country. A US ZIP fills in a missing city or state. A part that is still missing is left out. */
export function hashLocation(location: BuyerLocation | null | undefined): Record<string, string> {
  const zp = normalizeZip(location?.zip, location?.country)
  const country = normalizeCountry(location?.country)
  const fromZip = zipLocation((country ?? 'us') === 'us' ? zp : null)
  const parts = {
    zp,
    ct: normalizeCity(location?.city) ?? fromZip.city,
    st: normalizeState(location?.state) ?? fromZip.state,
    country,
  }
  return Object.fromEntries(Object.entries(parts).flatMap(([key, value]) => (value ? [[key, sha256(value)]] : [])))
}

/** external_id: the account when signed in, else this browser's random ID, else Meta's _fbp. Always hashed. */
export function hashedExternalId(from: { clerkUserId?: string | null; visitorId?: string | null; fbp?: string | null }): string | null {
  const id = from.clerkUserId?.trim() || (isVisitorId(from.visitorId) ? from.visitorId : null) || sanitizeMetaClickId(from.fbp)
  return id ? sha256(id) : null
}

type CookieReader = { get: (name: string) => { value: string } | undefined }

export function cookieExternalId(cookies: CookieReader, clerkUserId?: string | null): string | null {
  return hashedExternalId({ clerkUserId, visitorId: cookies.get(VISITOR_COOKIE)?.value, fbp: cookies.get('_fbp')?.value })
}

/** Everything the request says about the visitor. `sent` is what the page put in the body, when it does. */
export function requestMatch(
  req: { headers: Headers; cookies: CookieReader },
  clerkUserId?: string | null,
  sent?: { fbp?: unknown; fbc?: unknown },
): MetaMatchInput {
  const text = (value: unknown) => (typeof value === 'string' ? value : null)
  return {
    fbp: sanitizeMetaClickId(text(sent?.fbp)) ?? sanitizeMetaClickId(req.cookies.get('_fbp')?.value),
    fbc: sanitizeMetaClickId(text(sent?.fbc)) ?? sanitizeMetaClickId(req.cookies.get('_fbc')?.value) ?? sanitizeMetaClickId(req.cookies.get(CLICK_COOKIE)?.value),
    clientIp: req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || req.headers.get('x-real-ip'),
    clientUserAgent: req.headers.get('user-agent'),
    externalId: cookieExternalId(req.cookies, clerkUserId),
  }
}
