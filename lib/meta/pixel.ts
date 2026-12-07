/**
 * Client-side Meta Pixel helper.
 * The pixel id is NEXT_PUBLIC_META_PIXEL_ID when that is set, otherwise the
 * id already used on this site. Calls made before the bootstrap stub exists
 * wait briefly and then run, so the first ViewContent is not dropped.
 */

import { EXISTING_META_PIXEL_ID } from './events'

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

export function trackViewContent(params: {
  content_name: string
  content_ids: string[]
  content_type: string
  currency?: string
  value?: number
}): void {
  fbq('track', 'ViewContent', params)
}

export function trackAddToCart(params: {
  content_name: string
  content_ids: string[]
  content_type: string
  currency: string
  value: number
  num_items?: number
}, eventId?: string): void {
  fbq('track', 'AddToCart', params, eventId ? { eventID: eventId } : undefined)
}

export function trackInitiateCheckout(params: {
  content_name: string
  content_ids: string[]
  currency: string
  value: number
  num_items?: number
}, eventId?: string): void {
  fbq('track', 'InitiateCheckout', params, eventId ? { eventID: eventId } : undefined)
}

export function trackAddPaymentInfo(params: {
  content_name: string
  content_ids: string[]
  currency: string
  value: number
}, eventId?: string): void {
  fbq('track', 'AddPaymentInfo', params, eventId ? { eventID: eventId } : undefined)
}

export function trackPurchase(params: {
  content_name: string
  content_ids: string[]
  content_type: string
  currency: string
  value: number
  num_items?: number
}, eventId?: string): void {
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
