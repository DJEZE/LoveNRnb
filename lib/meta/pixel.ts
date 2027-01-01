import type { MetaBrandParams } from './brand-params'
/**
 * Client-side Meta Pixel helper.
 * The pixel id is NEXT_PUBLIC_META_PIXEL_ID when that is set, otherwise the
 * id already used on this site. Calls made before the bootstrap stub exists
 * wait briefly and then run, so the first ViewContent is not dropped.
 */

import { EXISTING_META_PIXEL_ID, normalizeEmail, normalizeGender, normalizeName, normalizePhone } from './events'
import { isHashedId } from './visitor'

declare global {
  interface Window {
    fbq?: (...args: unknown[]) => void
    _fbq?: unknown
  }
}

export function pixelId(): string | null {
  const fromEnv = process.env.NEXT_PUBLIC_META_PIXEL_ID?.trim()
  const id = fromEnv || EXISTING_META_PIXEL_ID
  return /^\d{5,20}$/.test(id) ? id : null
}

type QueuedCall = [string, string, Record<string, unknown> | undefined, Record<string, unknown> | undefined]

const queued: QueuedCall[] = []
let waiting = false

function deliver(event: string, name: string, params?: Record<string, unknown>, options?: Record<string, unknown>): void {
  if (!window.fbq) return
  if (options) window.fbq(event, name, params ?? {}, options)
  else window.fbq(event, name, params ?? {})
}

function flushQueued(): boolean {
  if (typeof window === 'undefined' || !window.fbq || !pixelId()) return false
  const batch = queued.splice(0)
  for (const [event, name, params, options] of batch) deliver(event, name, params, options)
  return true
}

export function fbq(event: string, name: string, params?: Record<string, unknown>, options?: Record<string, unknown>): void {
  if (typeof window === 'undefined' || !pixelId()) return
  if (!window.fbq) {
    queued.push([event, name, params, options])
    if (!waiting) {
      waiting = true
      const timer = window.setInterval(() => {
        if (!flushQueued()) return
        window.clearInterval(timer)
        waiting = false
      }, 200)
      window.setTimeout(() => {
        window.clearInterval(timer)
        waiting = false
      }, 8000)
    }
    return
  }
  deliver(event, name, params, options)
}

export function trackPageView(): void {
  fbq('track', 'PageView')
}

/** Meta's `contents`: [{ id, quantity }]. Here the id is the event and the quantity is people admitted. */
export type MetaContents = { id: string; quantity: number }[]

export function trackViewContent(params: {
  content_name: string
  content_ids: string[]
  content_type: string
  contents?: MetaContents
  currency?: string
  value?: number
} & MetaBrandParams): void {
  fbq('track', 'ViewContent', params)
}

export function trackAddToCart(params: {
  content_name: string
  content_ids: string[]
  content_type: string
  contents?: MetaContents
  currency: string
  value: number
  num_items?: number
} & MetaBrandParams, eventId?: string): void {
  fbq('track', 'AddToCart', params, eventId ? { eventID: eventId } : undefined)
}

export function trackInitiateCheckout(params: {
  content_name: string
  content_ids: string[]
  content_type?: string
  contents?: MetaContents
  currency: string
  value: number
  num_items?: number
} & MetaBrandParams, eventId?: string): void {
  fbq('track', 'InitiateCheckout', params, eventId ? { eventID: eventId } : undefined)
}

export function trackAddPaymentInfo(params: {
  content_name: string
  content_ids: string[]
  content_type?: string
  contents?: MetaContents
  currency: string
  value: number
} & MetaBrandParams, eventId?: string): void {
  fbq('track', 'AddPaymentInfo', params, eventId ? { eventID: eventId } : undefined)
}

export function trackPurchase(params: {
  content_name: string
  content_ids: string[]
  content_type: string
  contents?: MetaContents
  currency: string
  value: number
  num_items?: number
} & MetaBrandParams, eventId?: string): void {
  fbq('track', 'Purchase', params, eventId ? { eventID: eventId } : undefined)
}

export function trackLead(params?: Record<string, unknown>, eventId?: string): void {
  fbq('track', 'Lead', params ?? {}, eventId ? { eventID: eventId } : undefined)
}

export function trackSearch(params: { search_string: string }): void {
  fbq('track', 'Search', params)
}

export function trackCompleteRegistration(params?: Record<string, unknown>): void {
  fbq('track', 'CompleteRegistration', params ?? {})
}

let lastMatchKey = ''
let contact: Record<string, string> = {}
const externalIds: { guest: string | null; account: string | null } = { guest: null, account: null }

/** The hashed ID the pixel is sending right now. */
export function currentExternalId(): string | null {
  return externalIds.account ?? externalIds.guest
}

/** Each init replaces what the pixel knew before, so contact details and external_id always go together. */
function applyMatching(): void {
  const id = pixelId()
  if (typeof window === 'undefined' || !id) return
  const externalId = currentExternalId()
  const data = { ...contact, ...(externalId ? { external_id: externalId } : {}) }
  if (Object.keys(data).length === 0) return
  const key = JSON.stringify(data)
  if (key === lastMatchKey) return
  lastMatchKey = key
  fbq('init', id, data)
}

/**
 * external_id for every pixel event: a SHA-256, never a raw ID. "account" is the signed-in buyer, or the value
 * the server saved at checkout, and wins over this browser's "guest" ID.
 */
export function setExternalId(hashed: string | null | undefined, kind: keyof typeof externalIds): void {
  externalIds[kind] = isHashedId(hashed) ? hashed : null
  applyMatching()
}

/**
 * Advanced Matching: tells the pixel who the buyer is, so Meta can match the event to their Facebook or
 * Instagram account. Uses Meta's documented fbq('init', pixelId, { em, ph, fn, ln, ge }) call: the pixel hashes
 * the values with SHA-256 in the browser before anything is sent. Only called on the checkout, with what the
 * buyer typed, right before the checkout events fire. Sends nothing when there is nothing to match.
 */
export function setAdvancedMatching(user: {
  email?: string | null
  phone?: string | null
  firstName?: string | null
  lastName?: string | null
  gender?: string | null
}): void {
  const id = pixelId()
  if (typeof window === 'undefined' || !id) return
  const data: Record<string, string> = {}
  const email = user.email ? normalizeEmail(user.email) : ''
  if (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) data.em = email
  const phone = user.phone ? normalizePhone(user.phone) : ''
  if (phone.length >= 10) data.ph = phone
  const fn = normalizeName(user.firstName)
  if (fn) data.fn = fn
  const ln = normalizeName(user.lastName)
  if (ln) data.ln = ln
  const ge = normalizeGender(user.gender)
  if (ge && Object.keys(data).length > 0) data.ge = ge
  if (Object.keys(data).length === 0) return
  contact = data
  applyMatching()
}
