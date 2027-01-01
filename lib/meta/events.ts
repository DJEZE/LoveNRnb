import type { MetaBrandParams } from './brand-params'
import { CLICK_COOKIE, isHashedId } from './visitor'
/**
 * Pure Meta event helpers shared by the browser pixel and the Conversions API.
 *
 * ViewContent value is the lowest on-sale public per-person all-in price
 * (the same cents as the Buy button), in USD. When nothing is on sale, value
 * is omitted and currency is still USD.
 *
 * InitiateCheckout fires when the checkout step of the ticket sheet opens.
 * value is the amount due (all-in total minus any promo). num_items is the
 * number of tickets issued.
 *
 * Purchase uses event_id purchase_<paymentIntentId> in the browser and on
 * the server so Meta can dedupe them. It is sent only after the PaymentIntent
 * status is succeeded.
 */

/** Pixel that already shipped on LoveNRnB. An env value overrides it. */
export const EXISTING_META_PIXEL_ID = '2069390263954070'

export function isMetaExcludedPath(pathname: string): boolean {
  return pathname.startsWith('/buy')
    || pathname.startsWith('/pass')
    || pathname.startsWith('/admin')
    || pathname.startsWith('/scan')
}

/** One PageView per path once fbq exists. The same path does not fire twice. */
export function shouldSendPageView(input: {
  pathname: string
  lastSentPath: string | null
  pixelReady: boolean
}): boolean {
  if (!input.pixelReady) return false
  if (isMetaExcludedPath(input.pathname)) return false
  return input.lastSentPath !== input.pathname
}

/**
 * A Clerk account counts as new when createdAt is inside this window.
 * Signing in to an older account does not.
 */
export const NEW_ACCOUNT_WINDOW_MS = 5 * 60 * 1000

/** Client clocks can sit slightly behind Clerk's createdAt. */
export const REGISTRATION_FUTURE_SKEW_MS = 2 * 60 * 1000

export const COMPLETE_REGISTRATION_PARAMS = {
  status: true,
  content_name: 'account',
} as const

const CLERK_ACCOUNT_PATH = /^\/(account|sign-in|sign-up)(\/|$)/

export function registrationGuardKey(userId: string): string {
  return `meta_complete_registration:${userId}`
}

export function createdAtMillis(value: Date | number | string | null | undefined): number | null {
  if (value == null || value === '') return null
  if (value instanceof Date) {
    const ms = value.getTime()
    return Number.isFinite(ms) ? ms : null
  }
  if (typeof value === 'number') return Number.isFinite(value) ? value : null
  if (typeof value === 'string') {
    const ms = Date.parse(value)
    return Number.isFinite(ms) ? ms : null
  }
  return null
}

/**
 * True only for a brand-new account on a page where the pixel script is allowed.
 * Admin, scan, buy, and pass are the routes SiteAnalytics leaves unloaded.
 * alreadyTracked is the localStorage guard; a miss here must not set that guard.
 */
export function shouldTrackCompleteRegistration(input: {
  userId: string | null | undefined
  createdAt: Date | number | string | null | undefined
  now: number
  pathname: string
  alreadyTracked: boolean
}): boolean {
  if (!input.userId || input.alreadyTracked) return false
  if (isMetaExcludedPath(input.pathname)) return false
  const created = createdAtMillis(input.createdAt)
  if (created == null) return false
  const age = input.now - created
  return age <= NEW_ACCOUNT_WINDOW_MS && age >= -REGISTRATION_FUTURE_SKEW_MS
}

type RegistrationStorage = {
  getItem: (key: string) => string | null
  setItem: (key: string, value: string) => void
}

/** Claims the once-per-user slot. False means do not send CompleteRegistration. */
export function takeRegistrationSlot(input: {
  userId: string
  createdAt: Date | number | string | null | undefined
  now: number
  pathname: string
  storage: RegistrationStorage
  memory: Set<string>
}): boolean {
  const key = registrationGuardKey(input.userId)
  let stored: string | null = null
  try {
    stored = input.storage.getItem(key)
  } catch {
    stored = null
  }
  if (!shouldTrackCompleteRegistration({
    userId: input.userId,
    createdAt: input.createdAt,
    now: input.now,
    pathname: input.pathname,
    alreadyTracked: input.memory.has(key) || stored === '1',
  })) return false
  input.memory.add(key)
  try {
    if (input.storage.getItem(key) === '1') return false
    input.storage.setItem(key, '1')
  } catch {
    // Storage blocked. The in-memory set still stops a second fire in this tab.
  }
  return true
}

/** Mount the Clerk listener on account/sign-in/sign-up, or anywhere a session cookie already exists. */
export function shouldMountRegistrationTracker(pathname: string, sessionPresent: boolean): boolean {
  if (isMetaExcludedPath(pathname)) return false
  if (sessionPresent) return true
  return CLERK_ACCOUNT_PATH.test(pathname)
}

/** Browser Lead payload. No contact fields. Null on admin, scan, buy, and pass. */
export function leadForPath(input: {
  contentName: string
  pathname: string
  uuid: string
}): { eventId: string; params: { content_name: string } } | null {
  const contentName = input.contentName.trim()
  const uuid = input.uuid.trim()
  if (!contentName || !uuid) return null
  if (isMetaExcludedPath(input.pathname)) return null
  return {
    eventId: `lead_${uuid}`,
    params: { content_name: contentName },
  }
}

export function purchaseEventId(paymentIntentId: string): string {
  return `purchase_${paymentIntentId.trim()}`
}

export function shouldTrackPurchase(status: string | null | undefined): boolean {
  return status === 'succeeded'
}

export function centsToDollars(cents: number): number {
  if (!Number.isFinite(cents)) return 0
  return Math.round(cents) / 100
}

export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase()
}

/**
 * Meta phone matching: digits only, leading zeros removed.
 * A 10-digit US number gets country code 1. Longer numbers already include one.
 */
export function normalizePhone(phone: string): string {
  let digits = phone.replace(/\D/g, '').replace(/^0+/, '')
  if (digits.length === 10) digits = `1${digits}`
  return digits
}

/** Meta name matching: lowercase, no punctuation. "O'Neal" → "oneal". Accented letters stay, in one standard form. */
export function normalizeName(name: string | null | undefined): string {
  return (name ?? '').normalize('NFC').toLowerCase().replace(/[\p{P}\p{S}]/gu, '').trim()
}

/** Meta takes only "f" or "m". "Prefer not to say", non-binary and blank send nothing. */
export function normalizeGender(gender: string | null | undefined): 'f' | 'm' | null {
  const value = gender?.trim().toUpperCase()
  return value === 'FEMALE' ? 'f' : value === 'MALE' ? 'm' : null
}

export function sanitizeMetaClickId(value: string | null | undefined): string | null {
  if (!value) return null
  const trimmed = value.trim()
  if (!trimmed.startsWith('fb.') || trimmed.length > 500) return null
  if (!/^fb\.[A-Za-z0-9._-]+$/.test(trimmed)) return null
  return trimmed
}

export function sanitizeClientIp(ip: string | null | undefined): string | null {
  if (!ip) return null
  const trimmed = ip.trim()
  if (!trimmed || trimmed === 'unknown' || trimmed.length > 64) return null
  if (!/^[0-9a-fA-F:.]+$/.test(trimmed)) return null
  return trimmed
}

export function sanitizeUserAgent(ua: string | null | undefined): string | null {
  if (!ua) return null
  const trimmed = ua.replace(/[\r\n]/g, ' ').trim().slice(0, 500)
  return trimmed || null
}

export type MetaMatchInput = {
  fbp?: string | null
  fbc?: string | null
  clientIp?: string | null
  clientUserAgent?: string | null
  /** Already hashed (SHA-256). Anything else is dropped. */
  externalId?: string | null
}

/** Stripe PaymentIntent metadata keys the webhook fulfill path copies into CAPI. */
export function metaMatchMetadata(input: MetaMatchInput): Record<string, string> {
  const out: Record<string, string> = {}
  const fbp = sanitizeMetaClickId(input.fbp)
  const fbc = sanitizeMetaClickId(input.fbc)
  const ip = sanitizeClientIp(input.clientIp)
  const ua = sanitizeUserAgent(input.clientUserAgent)
  if (fbp) out.fbp = fbp
  if (fbc) out.fbc = fbc
  if (ip) out.client_ip = ip
  if (ua) out.client_ua = ua
  if (isHashedId(input.externalId)) out.ext_id = input.externalId
  return out
}

export function readBrowserMetaCookies(): { fbp?: string; fbc?: string } {
  if (typeof document === 'undefined') return {}
  const out: { fbp?: string; fbc?: string } = {}
  const fbp = sanitizeMetaClickId(cookieValue('_fbp'))
  const fbc = sanitizeMetaClickId(cookieValue('_fbc')) ?? sanitizeMetaClickId(cookieValue(CLICK_COOKIE))
  if (fbp) out.fbp = fbp
  if (fbc) out.fbc = fbc
  return out
}

export function cookieValue(name: string): string | null {
  const match = document.cookie.match(new RegExp(`(?:^|; )${name}=([^;]*)`))
  if (!match) return null
  try {
    return decodeURIComponent(match[1])
  } catch {
    return null
  }
}

export type PurchasePixel = {
  eventId: string
  params: {
    content_name: string
    content_ids: string[]
    content_type: 'product'
    contents: { id: string; quantity: number }[]
    currency: 'USD'
    value: number
    num_items: number
  } & MetaBrandParams
}

/** Browser Purchase payload. Null unless payment has succeeded. No buyer PII. */
export function browserPurchase(input: {
  status: string | null | undefined
  paymentIntentId: string
  totalCents: number
  contentName: string
  contentId: string
  numItems: number
  brand?: MetaBrandParams
}): PurchasePixel | null {
  if (!shouldTrackPurchase(input.status)) return null
  const paymentIntentId = input.paymentIntentId.trim()
  if (!paymentIntentId) return null
  return {
    eventId: purchaseEventId(paymentIntentId),
    params: {
      content_name: input.contentName,
      content_ids: [input.contentId],
      content_type: 'product',
      contents: [{ id: input.contentId, quantity: input.numItems }],
      currency: 'USD',
      value: centsToDollars(input.totalCents),
      num_items: input.numItems,
      ...(input.brand ?? {}),
    },
  }
}

/** sessionStorage key that makes the browser Purchase fire once per PaymentIntent, across the checkout and /buy/success pages. */
export function purchaseGuardKey(paymentIntentId: string): string {
  return `meta_purchase:${paymentIntentId.trim()}`
}

/** True when this tab has not sent the Purchase yet. Claims the slot. Storage blocked means a repeat is possible, and Meta dedupes by eventID. */
export function takePurchaseSlot(
  paymentIntentId: string,
  storage: { getItem: (key: string) => string | null; setItem: (key: string, value: string) => void },
): boolean {
  const key = purchaseGuardKey(paymentIntentId)
  try {
    if (storage.getItem(key) === '1') return false
    storage.setItem(key, '1')
  } catch {
    // Storage blocked: allow the send.
  }
  return true
}

/** True for a link that leaves the site for Laylo (laylo.com or a subdomain). */
export function isLayloUrl(href: string | null | undefined): boolean {
  if (!href) return false
  try {
    const host = new URL(href, 'https://www.lovenrnb.com').hostname.toLowerCase()
    return host === 'laylo.com' || host.endsWith('.laylo.com')
  } catch {
    return false
  }
}

const LEAD_EVENT_ID = /^lead_[0-9a-f-]{36}$/

export function isLeadEventId(value: unknown): value is string {
  return typeof value === 'string' && LEAD_EVENT_ID.test(value)
}
