import crypto from 'node:crypto'

export class ConfigError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'ConfigError'
  }
}

export function requireEnv(name: string): string {
  const value = process.env[name]?.trim()
  if (!value) {
    throw new ConfigError(`Missing required environment variable ${name}`)
  }
  return value
}

export function ticketKeyIsLive(key: string): boolean {
  return key.startsWith('sk_live_') || key.startsWith('rk_live_')
}

export function assertTestStripeKey(key: string): void {
  if (ticketKeyIsLive(key)) {
    if (process.env.TICKETS_ALLOW_LIVE_STRIPE !== 'yes') {
      throw new ConfigError(
        'Ticket checkout refuses a live Stripe key. Use a test key (sk_test_ or rk_test_). Nothing in this flow charges a live card.',
      )
    }
    const secret = process.env.STRIPE_TICKETS_WEBHOOK_SECRET?.trim() ?? ''
    if (!secret.startsWith('whsec_')) {
      throw new ConfigError(
        'Live ticket checkout requires STRIPE_TICKETS_WEBHOOK_SECRET to be set and start with whsec_.',
      )
    }
    return
  }
  if (!key.startsWith('sk_test_') && !key.startsWith('rk_test_')) {
    throw new ConfigError(
      'STRIPE_SECRET_KEY must be a Stripe test key (sk_test_ or rk_test_) for ticket checkout.',
    )
  }
}

export function siteOrigin(): string {
  const raw = requireEnv('NEXT_PUBLIC_SITE_URL')
  try {
    const url = new URL(raw)
    // The bare lovenrnb.com host redirects to www; links built from it must point at www directly.
    if (url.hostname === 'lovenrnb.com') url.hostname = 'www.lovenrnb.com'
    return url.origin
  } catch {
    throw new ConfigError('NEXT_PUBLIC_SITE_URL must be an absolute URL, such as https://example.vercel.app')
  }
}

/** Thirty minutes, plus a few seconds so Stripe still accepts expires_at if our clock is slightly ahead. */
export const HOLD_SECONDS = 30 * 60 + 30
export const GRACE_SECONDS = 5 * 60
export const CHECKOUT_RATE_LIMIT = 10
export const CHECKOUT_RATE_WINDOW_MS = 10 * 60 * 1000
export const EMAIL_MAX_ATTEMPTS = 5
export const EMAIL_BACKOFF_MS = [60_000, 5 * 60_000, 15 * 60_000, 60 * 60_000, 6 * 60 * 60_000]
export const WEBHOOK_FAILURE_COUNTER = 'stripe_tickets_webhook_failures'
export const EMAIL_FAILURE_COUNTER = 'ticket_email_failures'
export const SAMPLE_BANNER = 'This is a sample. It is not a real LoveNRnB show.'
export const SUPPORT_EMAIL = 'eze@lovenrnb.com'

export function holdWindow(now = Date.now()): { expiresAt: Date; graceUntil: Date } {
  const expiresAtSec = Math.floor(now / 1000) + HOLD_SECONDS
  const expiresAt = new Date(expiresAtSec * 1000)
  const graceUntil = new Date(expiresAt.getTime() + GRACE_SECONDS * 1000)
  return { expiresAt, graceUntil }
}

export function randomSuffix(): string {
  const alphabet = 'abcdefghijklmnopqrstuvwxyz'
  const bytes = crypto.randomBytes(8)
  return Array.from(bytes, (byte) => alphabet[byte % alphabet.length]).join('')
}
