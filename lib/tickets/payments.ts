import Stripe from 'stripe'
import { assertTestStripeKey, requireEnv } from './config'

const TICKET_API_VERSION: Stripe.LatestApiVersion = '2026-11-18.endive'

let cached: { key: string; client: Stripe } | null = null

export function getTicketStripe(): Stripe {
  const key = requireEnv('STRIPE_SECRET_KEY')
  assertTestStripeKey(key)
  if (!cached || cached.key !== key) {
    cached = {
      key,
      client: new Stripe(key, { apiVersion: TICKET_API_VERSION }),
    }
  }
  return cached.client
}

export type CheckoutSessionRequest = {
  holdId: string
  idempotencyKey: string
  integrationIdentifier: string
  expiresAt: Date
  customerEmail: string
  eventName: string
  tierName: string
  unitAmountCents: number
  quantity: number
  currency: string
  successUrl: string
  cancelUrl: string
  metadata: Record<string, string>
  sample: boolean
}

export type MultiCheckoutLineItem = {
  tierName: string
  unitAmountCents: number
  quantity: number
}

export type MultiCheckoutSessionRequest = {
  holdIds: string[]
  idempotencyKey: string
  integrationIdentifier: string
  expiresAt: Date
  customerEmail: string
  eventName: string
  currency: string
  lineItems: MultiCheckoutLineItem[]
  successUrl: string
  cancelUrl: string
  metadata: Record<string, string>
  sample: boolean
}

export type TicketPayments = {
  createCheckoutSession(input: CheckoutSessionRequest): Promise<{ id: string; url: string }>
  createMultiCheckoutSession(input: MultiCheckoutSessionRequest): Promise<{ id: string; url: string }>
  createRefund(input: { paymentIntentId: string; idempotencyKey: string }): Promise<{ id: string }>
}

export function stripePayments(): TicketPayments {
  const stripe = getTicketStripe()
  return {
    async createCheckoutSession(input) {
      const session = await stripe.checkout.sessions.create({
        mode: 'payment',
        expires_at: Math.floor(input.expiresAt.getTime() / 1000),
        customer_email: input.customerEmail,
        client_reference_id: input.holdId,
        success_url: input.successUrl,
        cancel_url: input.cancelUrl,
        metadata: input.metadata,
        integration_identifier: input.integrationIdentifier,
        line_items: [
          {
            quantity: input.quantity,
            price_data: {
              currency: input.currency,
              unit_amount: input.unitAmountCents,
              product_data: {
                name: `${input.eventName} — ${input.tierName}`.slice(0, 250),
                description: input.sample
                  ? 'Sample event. All-in price. This is the amount charged.'
                  : 'All-in price. This is the amount charged.',
              },
            },
          },
        ],
      }, {
        idempotencyKey: input.idempotencyKey,
      })
      if (!session.url) {
        throw new Error(`Stripe Checkout session ${session.id} did not return a URL`)
      }
      return { id: session.id, url: session.url }
    },
    async createMultiCheckoutSession(input) {
      const desc = input.sample
        ? 'Sample event. All-in price. This is the amount charged.'
        : 'All-in price. This is the amount charged.'
      const session = await stripe.checkout.sessions.create({
        mode: 'payment',
        expires_at: Math.floor(input.expiresAt.getTime() / 1000),
        customer_email: input.customerEmail,
        success_url: input.successUrl,
        cancel_url: input.cancelUrl,
        metadata: input.metadata,
        integration_identifier: input.integrationIdentifier,
        line_items: input.lineItems.map((item) => ({
          quantity: item.quantity,
          price_data: {
            currency: input.currency,
            unit_amount: item.unitAmountCents,
            product_data: {
              name: `${input.eventName} — ${item.tierName}`.slice(0, 250),
              description: desc,
            },
          },
        })),
      }, {
        idempotencyKey: input.idempotencyKey,
      })
      if (!session.url) {
        throw new Error(`Stripe multi-tier Checkout session ${session.id} did not return a URL`)
      }
      return { id: session.id, url: session.url }
    },
    async createRefund(input) {
      const refund = await stripe.refunds.create({
        payment_intent: input.paymentIntentId,
      }, {
        idempotencyKey: input.idempotencyKey,
      })
      return { id: refund.id }
    },
  }
}

export function constructTicketEvent(payload: string, signature: string): Stripe.Event {
  const secret = requireEnv('STRIPE_TICKETS_WEBHOOK_SECRET')
  return getTicketStripe().webhooks.constructEvent(payload, signature, secret)
}
