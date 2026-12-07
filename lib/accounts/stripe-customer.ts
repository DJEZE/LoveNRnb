export type StripeCustomerPlan =
  | { action: 'reuse'; stripeCustomerId: string }
  | { action: 'create'; idempotencyKey: string }

export function stripeCustomerPlan(storedId: string | null | undefined, clerkUserId: string): StripeCustomerPlan {
  if (storedId) return { action: 'reuse', stripeCustomerId: storedId }
  return { action: 'create', idempotencyKey: `clerk_customer_${clerkUserId}` }
}

export function paymentIntentCustomerFields(input: {
  stripeCustomerId?: string | null
  savePaymentMethod?: boolean
}): { customer?: string; setup_future_usage?: 'off_session' } {
  if (!input.stripeCustomerId) return {}
  const fields: { customer?: string; setup_future_usage?: 'off_session' } = {
    customer: input.stripeCustomerId,
  }
  if (input.savePaymentMethod) fields.setup_future_usage = 'off_session'
  return fields
}

export async function ensureStripeCustomer(input: {
  clerkUserId: string
  email: string
  name: string
  storedId: string | null
  create: (request: { email: string; name: string; idempotencyKey: string }) => Promise<{ id: string }>
  saveId: (stripeCustomerId: string) => Promise<string>
}): Promise<string> {
  const plan = stripeCustomerPlan(input.storedId, input.clerkUserId)
  if (plan.action === 'reuse') return plan.stripeCustomerId
  const created = await input.create({
    email: input.email,
    name: input.name,
    idempotencyKey: plan.idempotencyKey,
  })
  return input.saveId(created.id)
}
