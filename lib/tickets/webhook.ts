import crypto from 'node:crypto'
import { WEBHOOK_FAILURE_COUNTER } from './config'
import { bumpCounter, getPrisma } from './db'
import { brevoSender, type EmailSender } from './email'
import { applyDispute } from './disputes'
import { expireCheckoutSession, fulfillMultiTierSession, fulfillPaidSession, fulfillPaymentIntentSucceeded, releasePaymentIntentHolds } from './fulfill'
import { stripePayments, type TicketPayments } from './payments'
import { afterDoorFulfillment } from '@/lib/staff/door'
import { applyChargeRefunded } from './refunds'
import type { TicketWebhookEvent } from './stripe-events'

async function claim(eventId: string, eventType: string): Promise<'done' | 'work'> {
  const prisma = getPrisma()
  const id = crypto.randomUUID()
  const inserted = await prisma.$queryRaw<{ id: string }[]>`
    INSERT INTO webhook_events (id, provider, event_id, event_type, created_at)
    VALUES (${id}, 'stripe', ${eventId}, ${eventType}, NOW())
    ON CONFLICT (event_id) DO NOTHING
    RETURNING id
  `
  if (inserted.length > 0) return 'work'
  const row = await prisma.webhookEvent.findUnique({ where: { eventId } })
  if (!row) throw new Error(`Webhook event ${eventId} disappeared after a unique conflict`)
  if (row.processedAt) return 'done'
  return 'work'
}

async function markProcessed(eventId: string): Promise<void> {
  await getPrisma().webhookEvent.update({
    where: { eventId },
    data: { processedAt: new Date(), error: null },
  })
}

export async function acknowledgeWebhook(eventId: string, eventType: string): Promise<void> {
  const state = await claim(eventId, eventType)
  if (state === 'work') await markProcessed(eventId)
}

export async function processTicketWebhook(
  event: TicketWebhookEvent,
  deps?: { payments?: TicketPayments; sender?: EmailSender },
): Promise<{ duplicate: boolean }> {
  const state = await claim(event.id, event.type)
  if (state === 'done') return { duplicate: true }
  const payments = deps?.payments ?? stripePayments()
  const sender = deps?.sender ?? brevoSender
  try {
    switch (event.type) {
      case 'checkout.session.completed':
      case 'checkout.session.async_payment_succeeded':
        if (event.session.metadata.hold_ids) {
          await fulfillMultiTierSession(event.session, { payments, sender })
        } else {
          await fulfillPaidSession(event.session, { payments, sender })
        }
        break
      case 'checkout.session.async_payment_failed':
        break
      case 'checkout.session.expired':
        await expireCheckoutSession(event.session)
        break
      case 'payment_intent.succeeded':
        {
          const fulfilled = await fulfillPaymentIntentSucceeded(event.paymentIntent, { payments, sender })
          // Door sales: same fulfillment as online, then auto check-in + sales report row (both idempotent).
          if (fulfilled.kind === 'issued' && fulfilled.orderId && event.paymentIntent.metadata?.source === 'door') {
            await afterDoorFulfillment({
              orderId: fulfilled.orderId,
              staffEmail: event.paymentIntent.metadata.staff_email || 'door',
            })
          }
        }
        break
      case 'payment_intent.payment_failed':
      case 'payment_intent.canceled':
        await releasePaymentIntentHolds(event.paymentIntent)
        break
      case 'charge.refunded':
        await applyChargeRefunded(event.charge)
        break
      case 'charge.dispute.created':
      case 'charge.dispute.updated':
      case 'charge.dispute.closed':
        await applyDispute(event.dispute, event.type)
        break
      default:
        break
    }
    await markProcessed(event.id)
    return { duplicate: false }
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Webhook failed'
    try {
      await getPrisma().webhookEvent.update({
        where: { eventId: event.id },
        data: { error: message.slice(0, 500) },
      })
      await bumpCounter(WEBHOOK_FAILURE_COUNTER, {
        msg: 'ticket_webhook_failed',
        eventId: event.id,
        eventType: event.type,
        error: message.slice(0, 300),
      })
    } catch (logError) {
      console.error(JSON.stringify({
        level: 'error',
        msg: 'ticket_webhook_log_failed',
        eventId: event.id,
        error: logError instanceof Error ? logError.message : String(logError),
      }))
    }
    throw error
  }
}
