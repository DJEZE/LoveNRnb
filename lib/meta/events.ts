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

export function sanitizeMetaClickId(value: string | null | undefined): string | null {
  if (!value) return null
  const trimmed = value.trim()
  if (!trimmed.startsWith('fb.') || trimmed.length > 200) return null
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

/** Stripe PaymentIntent metadata keys the webhook fulfill path copies into CAPI. */
export function metaMatchMetadata(input: {
  fbp?: string | null
  fbc?: string | null
  clientIp?: string | null
  clientUserAgent?: string | null
}): Record<string, string> {
  const out: Record<string, string> = {}
  const fbp = sanitizeMetaClickId(input.fbp)
  const fbc = sanitizeMetaClickId(input.fbc)
  const ip = sanitizeClientIp(input.clientIp)
  const ua = sanitizeUserAgent(input.clientUserAgent)
  if (fbp) out.fbp = fbp
  if (fbc) out.fbc = fbc
  if (ip) out.client_ip = ip
  if (ua) out.client_ua = ua
  return out
}

export function readBrowserMetaCookies(): { fbp?: string; fbc?: string } {
  if (typeof document === 'undefined') return {}
  const out: { fbp?: string; fbc?: string } = {}
  const fbp = sanitizeMetaClickId(cookieValue('_fbp'))
  const fbc = sanitizeMetaClickId(cookieValue('_fbc'))
  if (fbp) out.fbp = fbp
  if (fbc) out.fbc = fbc
  return out
}

function cookieValue(name: string): string | null {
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
    currency: 'USD'
    value: number
    num_items: number
  }
}

/** Browser Purchase payload. Null unless payment has succeeded. No buyer PII. */
export function browserPurchase(input: {
  status: string | null | undefined
  paymentIntentId: string
  totalCents: number
  contentName: string
  contentId: string
  numItems: number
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
      currency: 'USD',
      value: centsToDollars(input.totalCents),
      num_items: input.numItems,
    },
  }
}
