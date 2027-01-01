import type { MetaBrandParams } from './brand-params'
/**
 * Meta Conversions API (server-side).
 * Sends Purchase to https://graph.facebook.com/v19.0/{pixel_id}/events.
 * Email and phone are normalized, then SHA-256 hashed. The call is skipped
 * when META_CONVERSIONS_API_ACCESS_TOKEN or the pixel id is missing, and a
 * network failure never throws.
 */

import { normalizeEmail, normalizeGender, normalizeName, normalizePhone, purchaseEventId } from './events'
import { hashLocation, normalizeBirthday, sha256, type BuyerLocation } from './match'
import { pixelId } from './pixel'
import { isHashedId } from './visitor'

/**
 * The live ticketing site the events happen on: https://www.lovenrnb.com. The bare lovenrnb.com redirects
 * there, so server events must name the www host to match the browser pixel and the verified domain.
 */
export function metaSiteOrigin(): string {
  try {
    const url = new URL(process.env.NEXT_PUBLIC_SITE_URL?.trim() || 'https://www.lovenrnb.com')
    if (url.hostname === 'lovenrnb.com') url.hostname = 'www.lovenrnb.com'
    return url.origin
  } catch {
    return 'https://www.lovenrnb.com'
  }
}

export function hashNormalizedEmail(email: string | null | undefined): string | null {
  if (!email) return null
  const normalized = normalizeEmail(email)
  if (!normalized) return null
  return sha256(normalized)
}

export function hashNormalizedPhone(phone: string | null | undefined): string | null {
  if (!phone) return null
  const normalized = normalizePhone(phone)
  if (!normalized) return null
  return sha256(normalized)
}

function hashName(value: string | null | undefined): string | null {
  const normalized = normalizeName(value)
  if (!normalized) return null
  return sha256(normalized)
}

export interface CapiUserData {
  email?: string | null
  phone?: string | null
  firstName?: string | null
  lastName?: string | null
  /** What the buyer picked at checkout. */
  gender?: string | null
  /** From the buyer's account profile, when they saved one. */
  birthday?: Date | null
  clientIpAddress?: string | null
  clientUserAgent?: string | null
  fbc?: string | null
  fbp?: string | null
  /** Already hashed (SHA-256). */
  externalId?: string | null
  /** The buyer's own location. Hashed here. */
  location?: BuyerLocation | null
}

export interface CapiPurchaseParams {
  paymentIntentId: string
  eventName: string
  eventSlug: string
  contentIds: string[]
  value: number
  currency: string
  numItems: number
  user: CapiUserData
  eventTime?: number
  /** Brand tags (brand, source_domain, event_city…) so the shared pixel can be split by brand. */
  brand?: MetaBrandParams
}

export function buildCapiUserData(user: CapiUserData): Record<string, unknown> {
  const ud: Record<string, unknown> = {}
  const em = hashNormalizedEmail(user.email)
  const ph = hashNormalizedPhone(user.phone)
  const fn = hashName(user.firstName)
  const ln = hashName(user.lastName)
  if (em) ud.em = em
  if (ph) ud.ph = ph
  if (fn) ud.fn = fn
  if (ln) ud.ln = ln
  const ge = normalizeGender(user.gender)
  const db = normalizeBirthday(user.birthday)
  if (ge) ud.ge = sha256(ge)
  if (db) ud.db = sha256(db)
  Object.assign(ud, hashLocation(user.location))
  if (isHashedId(user.externalId)) ud.external_id = user.externalId
  if (user.clientIpAddress) ud.client_ip_address = user.clientIpAddress
  if (user.clientUserAgent) ud.client_user_agent = user.clientUserAgent
  if (user.fbc) ud.fbc = user.fbc
  if (user.fbp) ud.fbp = user.fbp
  return ud
}

export function buildCapiPurchasePayload(params: CapiPurchaseParams): Record<string, unknown> {
  const payload: Record<string, unknown> = {
    data: [
      {
        event_name: 'Purchase',
        event_time: params.eventTime ?? Math.floor(Date.now() / 1000),
        event_id: purchaseEventId(params.paymentIntentId),
        action_source: 'website',
        user_data: buildCapiUserData(params.user),
        custom_data: {
          content_name: params.eventName,
          content_ids: params.contentIds,
          contents: params.contentIds.map((id) => ({ id, quantity: params.numItems })),
          content_type: 'product',
          currency: 'USD',
          value: params.value,
          num_items: params.numItems,
          ...(params.brand ?? {}),
        },
        event_source_url: `${metaSiteOrigin()}/e/${params.eventSlug}`,
      },
    ],
  }
  return payload
}

export type CapiSendResult =
  | { ok: true; eventId: string; eventsReceived: number; fbtraceId: string | null; attempts: number }
  | { ok: false; skipped: boolean; attempts: number }

const CAPI_ATTEMPTS = 3
const CAPI_BACKOFF_MS = [250, 750]

type CapiFetch = typeof fetch

/**
 * Sends one Purchase. Up to 3 tries with a short wait between them.
 * Logs carry only the event id, counts, Meta's trace id and status codes: never an email,
 * phone, name, IP address or user agent. This never throws, so Meta being down cannot affect an order.
 */
export async function sendCapiPurchase(
  params: CapiPurchaseParams,
  deps: { fetchImpl?: CapiFetch; sleep?: (ms: number) => Promise<void> } = {},
): Promise<CapiSendResult> {
  const accessToken = process.env.META_CONVERSIONS_API_ACCESS_TOKEN?.trim()
  const id = pixelId()
  if (!accessToken || !id || !params.paymentIntentId.trim()) return { ok: false, skipped: true, attempts: 0 }
  const fetchImpl = deps.fetchImpl ?? fetch
  const sleep = deps.sleep ?? ((ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms)))
  const eventId = purchaseEventId(params.paymentIntentId)
  const body = JSON.stringify(buildCapiPurchasePayload(params))

  for (let attempt = 1; attempt <= CAPI_ATTEMPTS; attempt += 1) {
    try {
      const res = await fetchImpl(
        `https://graph.facebook.com/v19.0/${id}/events?access_token=${encodeURIComponent(accessToken)}`,
        { method: 'POST', headers: { 'content-type': 'application/json' }, body },
      )
      const json = await res.json().catch(() => null) as {
        events_received?: number
        fbtrace_id?: string
        error?: { code?: number; type?: string; fbtrace_id?: string }
      } | null
      if (res.ok && typeof json?.events_received === 'number' && json.events_received >= 1) {
        console.info(JSON.stringify({
          level: 'info',
          msg: 'capi_purchase_sent',
          event_id: eventId,
          events_received: json.events_received,
          fbtrace_id: json.fbtrace_id ?? null,
        }))
        return { ok: true, eventId, eventsReceived: json.events_received, fbtraceId: json.fbtrace_id ?? null, attempts: attempt }
      }
      console.error(JSON.stringify({
        level: 'error',
        msg: 'capi_purchase_failed',
        event_id: eventId,
        attempt,
        status: res.status,
        meta_code: json?.error?.code ?? null,
        meta_type: json?.error?.type ?? null,
        fbtrace_id: json?.error?.fbtrace_id ?? json?.fbtrace_id ?? null,
      }))
    } catch {
      console.error(JSON.stringify({ level: 'error', msg: 'capi_purchase_failed', event_id: eventId, attempt, status: 0, reason: 'network' }))
    }
    if (attempt < CAPI_ATTEMPTS) await sleep(CAPI_BACKOFF_MS[attempt - 1] ?? 750)
  }
  return { ok: false, skipped: false, attempts: CAPI_ATTEMPTS }
}

export interface CapiLeadParams {
  eventId: string
  contentName: string
  /** Site path only, never a query string. */
  path: string
  user: CapiUserData
  eventTime?: number
}

export function buildCapiLeadPayload(params: CapiLeadParams): Record<string, unknown> {
  return {
    data: [
      {
        event_name: 'Lead',
        event_time: params.eventTime ?? Math.floor(Date.now() / 1000),
        event_id: params.eventId,
        action_source: 'website',
        user_data: buildCapiUserData(params.user),
        custom_data: { content_name: params.contentName },
        event_source_url: `${metaSiteOrigin()}${params.path}`,
      },
    ],
  }
}

/**
 * Server copy of a browser Lead (same event_id, so Meta dedupes the pair). One try, never throws.
 * Logs only the event id, counts and Meta's trace id. No personal data.
 */
export async function sendCapiLead(
  params: CapiLeadParams,
  deps: { fetchImpl?: CapiFetch } = {},
): Promise<boolean> {
  const accessToken = process.env.META_CONVERSIONS_API_ACCESS_TOKEN?.trim()
  const id = pixelId()
  if (!accessToken || !id) return false
  try {
    const res = await (deps.fetchImpl ?? fetch)(
      `https://graph.facebook.com/v19.0/${id}/events?access_token=${encodeURIComponent(accessToken)}`,
      { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(buildCapiLeadPayload(params)) },
    )
    const json = await res.json().catch(() => null) as { events_received?: number; fbtrace_id?: string } | null
    if (res.ok && (json?.events_received ?? 0) >= 1) {
      console.info(JSON.stringify({ level: 'info', msg: 'capi_lead_sent', event_id: params.eventId, events_received: json?.events_received, fbtrace_id: json?.fbtrace_id ?? null }))
      return true
    }
    console.error(JSON.stringify({ level: 'error', msg: 'capi_lead_failed', event_id: params.eventId, status: res.status }))
  } catch {
    console.error(JSON.stringify({ level: 'error', msg: 'capi_lead_failed', event_id: params.eventId, status: 0 }))
  }
  return false
}
