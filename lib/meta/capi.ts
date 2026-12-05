/**
 * Meta Conversions API (server-side).
 * Sends events to https://graph.facebook.com/v19.0/{pixel_id}/events
 * Uses SHA-256 hashed PII for advanced matching.
 */

import crypto from 'node:crypto'

function sha256(value: string): string {
  return crypto.createHash('sha256').update(value.trim().toLowerCase()).digest('hex')
}

function hashPhone(phone: string): string {
  // Strip non-digits, then hash
  return crypto.createHash('sha256').update(phone.replace(/\D/g, '')).digest('hex')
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
  orderId: string
  eventName: string
  eventSlug: string
  contentIds: string[]
  value: number
  currency: string
  numItems: number
  user: CapiUserData
  eventTime?: number
}

function buildUserData(user: CapiUserData): Record<string, unknown> {
  const ud: Record<string, unknown> = {}
  if (user.email) ud.em = sha256(user.email)
  if (user.phone) ud.ph = hashPhone(user.phone)
  if (user.firstName) ud.fn = sha256(user.firstName)
  if (user.lastName) ud.ln = sha256(user.lastName)
  if (user.clientIpAddress) ud.client_ip_address = user.clientIpAddress
  if (user.clientUserAgent) ud.client_user_agent = user.clientUserAgent
  if (user.fbc) ud.fbc = user.fbc
  if (user.fbp) ud.fbp = user.fbp
  return ud
}

export async function sendCapiPurchase(params: CapiPurchaseParams): Promise<void> {
  const accessToken = process.env.META_CONVERSIONS_API_ACCESS_TOKEN
  const pixelId = process.env.NEXT_PUBLIC_META_PIXEL_ID
  if (!accessToken || !pixelId) return

  const testEventCode = process.env.META_TEST_EVENT_CODE

  const payload: Record<string, unknown> = {
    data: [
      {
        event_name: 'Purchase',
        event_time: params.eventTime ?? Math.floor(Date.now() / 1000),
        event_id: `purchase_${params.orderId}`,
        action_source: 'website',
        user_data: buildUserData(params.user),
        custom_data: {
          content_name: params.eventName,
          content_ids: params.contentIds,
          content_type: 'product',
          currency: params.currency.toLowerCase(),
          value: params.value,
          num_items: params.numItems,
        },
        event_source_url: `${process.env.NEXT_PUBLIC_SITE_URL ?? 'https://lovenrnb.com'}/e/${params.eventSlug}`,
      },
    ],
  }

  if (testEventCode) payload.test_event_code = testEventCode

  try {
    const res = await fetch(
      `https://graph.facebook.com/v19.0/${pixelId}/events?access_token=${accessToken}`,
      {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(payload),
      }
    )
    if (!res.ok) {
      const body = await res.text()
      console.error('[CAPI] Purchase event failed:', res.status, body.slice(0, 300))
    }
  } catch (err) {
    console.error('[CAPI] Purchase event error:', err)
  }
}
