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
  feeCents: number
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
  feeCents: number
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

export function checkoutLineItems(input: {
  eventName: string
  currency: string
  sample: boolean
  lines: { name: string; unitAmountCents: number; quantity: number }[]
  feeCents: number
}): Stripe.Checkout.SessionCreateParams.LineItem[] {
  const ticketDescription = input.sample
    ? 'Sample event. Ticket price, before the service fee.'
    : 'Ticket price, before the service fee.'
  const items: Stripe.Checkout.SessionCreateParams.LineItem[] = input.lines.map((line) => ({
    quantity: line.quantity,
    price_data: {
      currency: input.currency,
      unit_amount: line.unitAmountCents,
      product_data: {
        name: `${input.eventName} — ${line.name}`.slice(0, 250),
        description: ticketDescription,
      },
    },
  }))
  if (input.feeCents > 0) {
    items.push({
      quantity: 1,
      price_data: {
        currency: input.currency,
        unit_amount: input.feeCents,
        product_data: {
          name: 'Service fee (incl. sales tax)',
          description: 'Service fee (incl. sales tax)',
        },
      },
    })
  }
  return items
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
        line_items: checkoutLineItems({
          eventName: input.eventName,
          currency: input.currency,
          sample: input.sample,
          feeCents: input.feeCents,
          lines: [{ name: input.tierName, unitAmountCents: input.unitAmountCents, quantity: input.quantity }],
        }),
      }, {
        idempotencyKey: input.idempotencyKey,
      })
      if (!session.url) {
        throw new Error(`Stripe Checkout session ${session.id} did not return a URL`)
      }
      return { id: session.id, url: session.url }
    },
    async createMultiCheckoutSession(input) {
      const session = await stripe.checkout.sessions.create({
        mode: 'payment',
        expires_at: Math.floor(input.expiresAt.getTime() / 1000),
        customer_email: input.customerEmail,
        success_url: input.successUrl,
        cancel_url: input.cancelUrl,
        metadata: input.metadata,
        integration_identifier: input.integrationIdentifier,
        line_items: checkoutLineItems({
          eventName: input.eventName,
          currency: input.currency,
          sample: input.sample,
          feeCents: input.feeCents,
          lines: input.lineItems.map((item) => ({
            name: item.tierName,
            unitAmountCents: item.unitAmountCents,
            quantity: item.quantity,
          })),
        }),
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
