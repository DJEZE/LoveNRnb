/**
 * Meta Conversions API (server-side).
 * Sends Purchase to https://graph.facebook.com/v19.0/{pixel_id}/events.
 * Email and phone are normalized, then SHA-256 hashed. The call is skipped
 * when META_CONVERSIONS_API_ACCESS_TOKEN or the pixel id is missing, and a
 * network failure never throws.
 */

import crypto from 'node:crypto'
import { normalizeEmail, normalizePhone, purchaseEventId } from './events'
import { pixelId } from './pixel'

function sha256(value: string): string {
  return crypto.createHash('sha256').update(value).digest('hex')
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
  if (!value) return null
  const normalized = value.trim().toLowerCase()
  if (!normalized) return null
  return sha256(normalized)
}

export interface CapiUserData {
  email?: string | null
  phone?: string | null
  firstName?: string | null
  lastName?: string | null
  clientIpAddress?: string | null
  clientUserAgent?: string | null
  fbc?: string | null
  fbp?: string | null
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
          content_type: 'product',
          currency: 'USD',
          value: params.value,
          num_items: params.numItems,
        },
        event_source_url: `${process.env.NEXT_PUBLIC_SITE_URL ?? 'https://lovenrnb.com'}/e/${params.eventSlug}`,
      },
    ],
  }
  const testEventCode = process.env.META_TEST_EVENT_CODE?.trim()
  if (testEventCode) payload.test_event_code = testEventCode
  return payload
}

export async function sendCapiPurchase(params: CapiPurchaseParams): Promise<void> {
  const accessToken = process.env.META_CONVERSIONS_API_ACCESS_TOKEN?.trim()
  const id = pixelId()
  if (!accessToken || !id || !params.paymentIntentId.trim()) return

  try {
    const res = await fetch(
      `https://graph.facebook.com/v19.0/${id}/events?access_token=${encodeURIComponent(accessToken)}`,
      {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(buildCapiPurchasePayload(params)),
      },
    )
    if (!res.ok) {
      const body = await res.text()
      console.error('[CAPI] Purchase event failed:', res.status, body.slice(0, 300))
    }
  } catch (err) {
    console.error('[CAPI] Purchase event error:', err instanceof Error ? err.message : 'request failed')
  }
}
