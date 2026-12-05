import Stripe from 'stripe'
import { getStripe } from './shop'
import { ticketKeyIsLive } from './tickets/config'

export const STRIPE_HEALTH_TIMEOUT_MS = 4_000

export type StripeKeyHealth = {
  ok: boolean
  mode: 'live' | 'test'
  error?: string
}

// Method on a plain object so tests can replace the call without a network request.
export const stripeBalance = {
  retrieve(options?: Stripe.RequestOptions): Promise<unknown> {
    return getStripe().balance.retrieve({}, options)
  },
}

function stripeKeyMode(key: string | undefined): 'live' | 'test' {
  return ticketKeyIsLive(key?.trim() ?? '') ? 'live' : 'test'
}

export async function stripeKeyHealth(): Promise<StripeKeyHealth> {
  const mode = stripeKeyMode(process.env.STRIPE_SECRET_KEY)
  try {
    const request = stripeBalance.retrieve({
      timeout: STRIPE_HEALTH_TIMEOUT_MS,
      maxNetworkRetries: 0,
    })
    // A late rejection after the deadline must not surface Stripe's message.
    void request.catch(() => {})
    await deadline(request, STRIPE_HEALTH_TIMEOUT_MS + 1_000)
    return { ok: true, mode }
  } catch (err) {
    const error = missingStripeKey(err) ? 'missing_key' : stripeErrorLabel(err)
    console.error(JSON.stringify({
      level: 'error',
      msg: 'stripe_health_failed',
      mode,
      error,
    }))
    return { ok: false, mode, error }
  }
}

function deadline<T>(promise: Promise<T>, ms: number): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined
  const timed = new Promise<never>((_, reject) => {
    timer = setTimeout(() => {
      const error = new Error('timeout')
      error.name = 'TimeoutError'
      reject(error)
    }, ms)
  })
  return Promise.race([promise, timed]).finally(() => {
    if (timer) clearTimeout(timer)
  })
}

function missingStripeKey(err: unknown): boolean {
  return err instanceof Error && err.message === 'Missing STRIPE_SECRET_KEY'
}

// Stripe copies a fragment of the key into `message`. Keep type and code only.
function stripeErrorLabel(err: unknown): string {
  if (isTimeout(err)) return 'timeout'
  const code = safeToken(field(err, 'code'))
  const rawType = safeToken(field(err, 'rawType'))
  if (code) return code
  if (rawType) return rawType
  const type = safeToken(field(err, 'type'))
  if (type) return type
  return 'stripe_error'
}

function isTimeout(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false
  const rec = err as { code?: unknown; name?: unknown }
  return rec.code === 'ETIMEDOUT' || rec.name === 'TimeoutError' || rec.name === 'AbortError'
}

function field(err: unknown, name: string): unknown {
  if (!err || typeof err !== 'object') return undefined
  return (err as Record<string, unknown>)[name]
}

function safeToken(value: unknown): string {
  if (typeof value !== 'string' || value.length === 0 || value.length > 80) return ''
  if (/sk_|rk_|pk_|whsec_/i.test(value)) return ''
  if (!/^[A-Za-z][A-Za-z0-9_]*$/.test(value)) return ''
  return value
}
