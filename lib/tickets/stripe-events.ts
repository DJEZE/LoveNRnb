import type Stripe from 'stripe'

export type PaymentBilling = {
  name: string | null
  email: string | null
  phone: string | null
}

export type SessionSnapshot = {
  id: string
  payment_status: string | null
  amount_total: number | null
  currency: string | null
  payment_intent: string | null
  metadata: Record<string, string>
  customerName?: string | null
  /** Name, email, and phone from the charge or payment method. Metadata wins when both exist. */
  billing?: PaymentBilling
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
  billing?: PaymentBilling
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

function cleanBilling(value: string | null | undefined): string | null {
  const trimmed = value?.trim() ?? ''
  return trimmed || null
}

type BillingDetails = {
  name?: string | null
  email?: string | null
  phone?: string | null
}

type BillingCarrier = {
  receipt_email?: string | null
  shipping?: { name?: string | null; phone?: string | null } | null
  charges?: { data?: Array<{ billing_details?: BillingDetails | null }> | null } | null
  latest_charge?: string | { billing_details?: BillingDetails | null } | null
  payment_method?: string | { billing_details?: BillingDetails | null } | null
}

/** Charge billing details, then an expanded charge or payment method, then receipt email and shipping. */
export function readPaymentBilling(intent: BillingCarrier): PaymentBilling {
  const listed = intent.charges?.data?.map((charge) => charge.billing_details).find((details) => details)
  const latest = intent.latest_charge && typeof intent.latest_charge === 'object' ? intent.latest_charge.billing_details : null
  const method = intent.payment_method && typeof intent.payment_method === 'object' ? intent.payment_method.billing_details : null
  const billing = listed || latest || method
  return {
    name: cleanBilling(billing?.name) || cleanBilling(intent.shipping?.name),
    email: cleanBilling(billing?.email) || cleanBilling(intent.receipt_email),
    phone: cleanBilling(billing?.phone) || cleanBilling(intent.shipping?.phone),
  }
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
          billing: readPaymentBilling(paymentIntent),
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
