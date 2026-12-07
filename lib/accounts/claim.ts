import { linkVerifiedOrders, upsertClerkUser } from './sync'
import type { ClerkProfile } from './clerk-event'
import { consumeRateLimit } from '@/lib/tickets/rate-limit'

export type ClaimSender = (message: { to: string; subject: string; text: string }) => Promise<'sent' | 'skipped'>

export type ClaimResult =
  | { ok: true; status: 'attached' }
  | { ok: false; status: number; error: 'not_found' | 'rate_limited'; retryAt?: Date }

/**
 * Signed-in users with a verified email get the guest orders for that email.
 * The order number is not read. It is not an access credential.
 */
export async function startClaim(input: {
  profile: ClerkProfile
  orderNumber?: string
  send?: ClaimSender
  now?: Date
}): Promise<ClaimResult> {
  void input.orderNumber
  void input.send
  const limited = await consumeRateLimit({
    route: 'POST /api/customer/claim',
    subject: input.profile.clerkUserId,
    limit: 5,
    windowMs: 10 * 60 * 1000,
    now: input.now,
  })
  if (!limited.allowed) {
    return { ok: false, status: 429, error: 'rate_limited', retryAt: limited.retryAt }
  }
  if (!input.profile.primaryEmailVerified || !input.profile.primaryEmail) {
    return { ok: false, status: 400, error: 'not_found' }
  }
  const customerId = await upsertClerkUser(input.profile)
  await linkVerifiedOrders(customerId, input.profile.clerkUserId, input.profile.primaryEmail)
  return { ok: true, status: 'attached' }
}
