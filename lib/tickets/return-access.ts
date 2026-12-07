import crypto from 'node:crypto'
import { requireEnv, siteOrigin } from './config'
import { ticketReturnPath } from './return-path'

/** Guest credential for a $0 promo order. Same role as a Stripe PaymentIntent client secret. */
export function freeOrderClientSecret(paymentIntentId: string): string {
  const key = requireEnv('TICKET_SIGNING_PRIVATE_KEY')
  const mac = crypto.createHmac('sha256', key).update(`lovenrnb.free-return.v1.${paymentIntentId}`).digest('base64url')
  return `free_${mac}`
}

export function secretsMatch(expected: string, provided: string): boolean {
  const left = Buffer.from(expected)
  const right = Buffer.from(provided)
  if (left.length === 0 || left.length !== right.length) return false
  return crypto.timingSafeEqual(left, right)
}

export function ticketReturnUrl(paymentIntentId: string, clientSecret: string): string {
  return `${siteOrigin()}${ticketReturnPath(paymentIntentId, clientSecret)}`
}
