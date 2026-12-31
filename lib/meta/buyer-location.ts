import { getTicketStripe } from '@/lib/tickets/payments'
import type { BuyerLocation } from './match'

const LOOKUP_MS = 3000

async function stripeBillingLocation(paymentIntentId: string): Promise<BuyerLocation | null> {
  const intent = await getTicketStripe().paymentIntents.retrieve(paymentIntentId, { expand: ['latest_charge'] }, { timeout: LOOKUP_MS, maxNetworkRetries: 0 })
  const charge = typeof intent.latest_charge === 'object' ? intent.latest_charge : null
  const address = charge?.billing_details?.address
  return address ? { city: address.city, state: address.state, zip: address.postal_code, country: address.country } : null
}

/**
 * The buyer's own billing location from Stripe. Null when there is none, or Stripe is slow or down: the
 * Purchase is then sent without it. Never the event or venue location.
 */
export async function buyerLocation(paymentIntentId: string, lookup = stripeBillingLocation, waitMs = LOOKUP_MS): Promise<BuyerLocation | null> {
  // Free orders have no Stripe payment.
  if (!/^pi_[A-Za-z0-9_]+$/.test(paymentIntentId)) return null
  let timer: ReturnType<typeof setTimeout> | undefined
  try {
    return await Promise.race([
      lookup(paymentIntentId),
      new Promise<never>((_, reject) => { timer = setTimeout(() => reject(new Error('timeout')), waitMs) }),
    ])
  } catch (error) {
    // The error's type only. Stripe messages can quote what was sent.
    console.warn(JSON.stringify({ level: 'warn', msg: 'capi_billing_lookup_failed', reason: error instanceof Error && error.message === 'timeout' ? 'timeout' : (error as { type?: string } | null)?.type ?? 'error' }))
    return null
  } finally {
    clearTimeout(timer)
  }
}
