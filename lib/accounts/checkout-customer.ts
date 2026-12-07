import type { ClerkProfile } from './clerk-event'
import { deliverableEmail, upsertClerkUser } from './sync'
import { ensureStripeCustomer } from './stripe-customer'
import { getPrisma, isUniqueConflict } from '@/lib/tickets/db'
import { getTicketStripe } from '@/lib/tickets/payments'

export async function stripeCustomerForSave(
  profile: ClerkProfile,
  payer: { email: string; name: string },
): Promise<string | null> {
  try {
    const customerId = await upsertClerkUser(profile)
    const account = await getPrisma().customer.findUnique({ where: { id: customerId } })
    if (!account || account.deletedAt) return null
    const email = deliverableEmail(account.email) ? account.email : payer.email.trim().toLowerCase()
    if (!deliverableEmail(email)) return null
    return await ensureStripeCustomer({
      clerkUserId: profile.clerkUserId,
      email,
      name: account.name || payer.name,
      storedId: account.stripeCustomerId,
      create: async (request) => {
        const customer = await getTicketStripe().customers.create({
          email: request.email,
          name: request.name,
          metadata: { clerk_user_id: profile.clerkUserId },
        }, {
          idempotencyKey: request.idempotencyKey,
        })
        return { id: customer.id }
      },
      saveId: async (stripeCustomerId) => {
        try {
          await getPrisma().customer.update({
            where: { id: account.id },
            data: { stripeCustomerId },
          })
          return stripeCustomerId
        } catch (error) {
          if (!isUniqueConflict(error)) throw error
          const again = await getPrisma().customer.findUnique({ where: { id: account.id } })
          return again?.stripeCustomerId || stripeCustomerId
        }
      },
    })
  } catch (error) {
    console.error(JSON.stringify({
      level: 'error',
      msg: 'stripe_customer_unavailable',
      error: error instanceof Error ? error.message : 'Stripe customer was not saved',
    }))
    return null
  }
}
