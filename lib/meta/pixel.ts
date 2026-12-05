/**
 * Client-side Meta Pixel helper.
 * All calls are no-ops when the pixel ID is not configured or fbq is absent.
 */

declare global {
  interface Window {
    fbq?: (...args: unknown[]) => void
    _fbq?: unknown
  }
}

export function pixelId(): string | null {
  return process.env.NEXT_PUBLIC_META_PIXEL_ID ?? null
}

export function fbq(event: string, name: string, params?: Record<string, unknown>, options?: Record<string, unknown>): void {
  if (typeof window === 'undefined' || !window.fbq || !pixelId()) return
  if (options) {
    window.fbq(event, name, params ?? {}, options)
  } else {
    window.fbq(event, name, params ?? {})
  }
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
