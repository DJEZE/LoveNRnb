import { orderBrandParams } from './order-brand'
import { Prisma } from '@prisma/client'
import { getPrisma } from '@/lib/tickets/db'
import { pixelId } from './pixel'
import { sendCapiPurchase, type CapiSendResult } from './capi'
import { purchaseAdmissions } from './admissions'

/**
 * Sends a server Purchase for an order at most once.
 *
 * orders.capi_purchase_sent_at marks "sent, or being sent right now". It is claimed with one atomic
 * UPDATE ... WHERE capi_purchase_sent_at IS NULL, so two webhooks (checkout.session.completed and
 * payment_intent.succeeded, or a Stripe retry) can never both send. If Meta does not confirm after
 * the retries, the claim is cleared again so a later webhook retry can try once more. A crash in the
 * middle leaves the claim in place: that can only miss an event, never duplicate one.
 *
 * Purchase value is Stripe's amount_total: the all-in amount the buyer paid, fees included. That is
 * the chosen basis and it must stay that way so Meta's value matches the money collected.
 */
export async function claimCapiPurchase(orderId: string): Promise<'claimed' | 'already_sent' | 'unavailable'> {
  try {
    const rows = await getPrisma().$queryRaw<{ id: string }[]>(Prisma.sql`
      UPDATE orders SET capi_purchase_sent_at = NOW()
      WHERE id = ${orderId} AND capi_purchase_sent_at IS NULL
      RETURNING id`)
    return rows.length === 1 ? 'claimed' : 'already_sent'
  } catch (error) {
    // The column is added by migration 20261216000000. Until it exists, send as before (Meta also dedupes by event_id).
    console.error(JSON.stringify({ level: 'error', msg: 'capi_claim_unavailable', error: error instanceof Error ? error.message.slice(0, 120) : 'unknown' }))
    return 'unavailable'
  }
}

export async function releaseCapiPurchase(orderId: string): Promise<void> {
  try {
    await getPrisma().$executeRaw(Prisma.sql`UPDATE orders SET capi_purchase_sent_at = NULL WHERE id = ${orderId}`)
  } catch {
    // Nothing to do. The order is unaffected.
  }
}

export async function sendOrderPurchaseOnce(
  orderId: string,
  session: { amount_total: number | null; payment_intent: string | null; metadata: Record<string, string> },
  deps: { send?: typeof sendCapiPurchase } = {},
): Promise<'sent' | 'skipped' | 'duplicate' | 'failed'> {
  const paymentIntentId = session.payment_intent?.trim() ?? ''
  if (!paymentIntentId) return 'skipped'
  // Door sales (Tap to Pay at the venue) are not website conversions, so they are not sent to Meta as such.
  if (session.metadata.source === 'door' || session.metadata.channel === 'door') return 'skipped'
  if (!process.env.META_CONVERSIONS_API_ACCESS_TOKEN?.trim() || !pixelId()) return 'skipped'
  const send = deps.send ?? sendCapiPurchase
  try {
    const prisma = getPrisma()
    const order = await prisma.order.findUnique({
      where: { id: orderId },
      include: {
        items: { include: { ticketType: { select: { bundleSize: true, isTable: true } } } },
        tickets: { take: 1, include: { ticketType: { include: { event: true } } } },
      },
    })
    if (!order) return 'skipped'
    const event = order.tickets[0]?.ticketType?.event
    if (!event) return 'skipped'

    const claim = await claimCapiPurchase(orderId)
    if (claim === 'already_sent') return 'duplicate'

    const result: CapiSendResult = await send({
      paymentIntentId,
      eventName: event.name,
      eventSlug: event.slug,
      contentIds: [event.id],
      value: (session.amount_total ?? 0) / 100,
      currency: 'USD',
      numItems: purchaseAdmissions(order.items.map((item) => ({
        quantity: item.quantity,
        admits: item.admits,
        bundleSize: item.ticketType.bundleSize,
        isTable: item.ticketType.isTable,
      }))),
      brand: await orderBrandParams(orderId),
      user: {
        email: order.email,
        phone: order.buyerPhone ?? order.phone,
        firstName: order.buyerFirstName,
        lastName: order.buyerLastName,
        clientIpAddress: session.metadata.client_ip ?? null,
        clientUserAgent: session.metadata.client_ua ?? null,
        fbp: session.metadata.fbp ?? null,
        fbc: session.metadata.fbc ?? null,
      },
    })
    if (result.ok) return 'sent'
    if (claim === 'claimed') await releaseCapiPurchase(orderId)
    return result.skipped ? 'skipped' : 'failed'
  } catch {
    return 'failed'
  }
}
