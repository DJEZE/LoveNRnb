import { orderBrandParams } from './order-brand'
import { getPrisma } from '@/lib/tickets/db'
import { browserPurchase, type PurchasePixel } from './events'
import { purchaseAdmissions } from './admissions'

/**
 * What /buy/success needs to fire the browser Purchase after a redirect payment (3DS, bank check).
 * Built on the server from the paid order, so it only exists once payment really succeeded.
 * Same value (all-in amount paid), currency and num_items (people admitted) as the checkout page and the server event.
 */
export async function loadPurchasePixel(orderId: string): Promise<(PurchasePixel & { paymentIntentId: string }) | null> {
  const order = await getPrisma().order.findUnique({
    where: { id: orderId },
    include: {
      event: { select: { id: true, name: true } },
      items: { include: { ticketType: { select: { bundleSize: true, isTable: true } } } },
    },
  })
  const paymentIntentId = order?.stripePaymentIntentId?.trim() ?? ''
  if (!order || order.status !== 'paid' || order.failureReason || !/^pi_[A-Za-z0-9_]+$/.test(paymentIntentId)) return null
  if (order.totalCents <= 0) return null
  const pixel = browserPurchase({
    status: 'succeeded',
    paymentIntentId,
    totalCents: order.totalCents,
    contentName: order.event.name,
    contentId: order.event.id,
    numItems: purchaseAdmissions(order.items.map((item) => ({
      quantity: item.quantity,
      admits: item.admits,
      bundleSize: item.ticketType.bundleSize,
      isTable: item.ticketType.isTable,
    }))),
    brand: await orderBrandParams(order.id),
  })
  return pixel ? { ...pixel, paymentIntentId } : null
}
