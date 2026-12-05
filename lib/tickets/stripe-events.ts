import type Stripe from 'stripe'

export type SessionSnapshot = {
  id: string
  payment_status: string | null
  amount_total: number | null
  currency: string | null
  payment_intent: string | null
  metadata: Record<string, string>
  customerName?: string | null
}

export type ChargeSnapshot = {
  id: string
  amount: number
  amount_refunded: number
  payment_intent: string | null
  refunds: { id: string; amount: number; status: string | null }[]
}

export type DisputeSnapshot = {
  id: string
  amount: number
  reason: string
  status: string
  payment_intent: string | null
  chargeId: string | null
  evidenceDueBy: number | null
}

export type PaymentIntentSnapshot = {
  id: string
  status: string
  amount: number
  currency: string
  metadata: Record<string, string>
}

export type TicketWebhookEvent =
  | {
      id: string
      type: 'checkout.session.completed' | 'checkout.session.async_payment_succeeded' | 'checkout.session.async_payment_failed' | 'checkout.session.expired'
      session: SessionSnapshot
    }
  | {
      id: string
      type: 'payment_intent.succeeded' | 'payment_intent.payment_failed' | 'payment_intent.canceled'
      paymentIntent: PaymentIntentSnapshot
    }
  | { id: string; type: 'charge.refunded'; charge: ChargeSnapshot }
  | {
      id: string
      type: 'charge.dispute.created' | 'charge.dispute.updated' | 'charge.dispute.closed'
      dispute: DisputeSnapshot
    }

function idOf(value: string | { id: string } | null | undefined): string | null {
  if (!value) return null
  return typeof value === 'string' ? value : value.id
}

export function toTicketEvent(event: Stripe.Event): TicketWebhookEvent | null {
  switch (event.type) {
    case 'checkout.session.completed':
    case 'checkout.session.async_payment_succeeded':
    case 'checkout.session.async_payment_failed':
    case 'checkout.session.expired': {
      const session = event.data.object as Stripe.Checkout.Session
      return {
        id: event.id,
        type: event.type,
        session: {
          id: session.id,
          payment_status: session.payment_status,
          amount_total: session.amount_total,
          currency: session.currency,
          payment_intent: idOf(session.payment_intent),
          metadata: session.metadata ?? {},
          customerName: session.customer_details?.name ?? null,
        },
      }
    }
    case 'payment_intent.succeeded':
    case 'payment_intent.payment_failed':
    case 'payment_intent.canceled': {
      const paymentIntent = event.data.object as Stripe.PaymentIntent
      return {
        id: event.id,
        type: event.type,
        paymentIntent: {
          id: paymentIntent.id,
          status: paymentIntent.status,
          amount: paymentIntent.amount,
          currency: paymentIntent.currency,
          metadata: paymentIntent.metadata ?? {},
        },
      }
    }
    case 'charge.refunded': {
      const charge = event.data.object as Stripe.Charge
      return {
        id: event.id,
        type: event.type,
        charge: {
          id: charge.id,
          amount: charge.amount,
          amount_refunded: charge.amount_refunded,
          payment_intent: idOf(charge.payment_intent),
          refunds: (charge.refunds?.data ?? []).map((refund) => ({
            id: refund.id,
            amount: refund.amount,
            status: refund.status,
          })),
        },
      }
    }
    case 'charge.dispute.created':
    case 'charge.dispute.updated':
    case 'charge.dispute.closed': {
      const dispute = event.data.object as Stripe.Dispute
      return {
        id: event.id,
        type: event.type,
        dispute: {
          id: dispute.id,
          amount: dispute.amount,
          reason: dispute.reason,
          status: dispute.status,
          payment_intent: idOf(dispute.payment_intent),
          chargeId: idOf(dispute.charge),
          evidenceDueBy: dispute.evidence_details?.due_by ?? null,
        },
      }
    }
    default:
      return null
  }
}
