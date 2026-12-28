import crypto from 'node:crypto'
import type { PaymentIntentSnapshot, SessionSnapshot } from './stripe-events'
import type { EmailSender } from './email'
import { ensureTicketEmail } from './email'
import { isDoorPlaceholderEmail } from '@/lib/staff/door-email'
import { getPrisma, isCapViolation, isUniqueConflict, type Tx } from './db'
import { heldAdmissions, lockTicketType, releaseSignaledHolds } from './inventory'
import type { TicketPayments } from './payments'
import { completeOversellRefund } from './refunds'
import { feeUnitsForHold } from './bundle'
import { priceLines, type PricedOrder } from './order-pricing'
import { fulfillCustomDoorSale, isCustomDoorPayment } from './door-custom'
import { PromoUnavailable, promoIsRedeemable } from './promo'
import { clerkUserIdFromMetadata } from '@/lib/accounts/clerk-id'
import { allocatePublicNumber } from './public-number'
import { buyerForOrder, type StoredBuyer } from './buyer'
import { syncBuyerToLaylo } from './laylo'
import { syncBrevoContact } from '@/lib/accounts/brevo-contact'
import { onOrderIssued } from '@/lib/fiftyfridays/confirm'

/** City of the venue the order is for, for the buyer's Brevo CITY tag. Null on any error. */
async function orderCity(orderId: string): Promise<string | null> {
  try {
    const order = await getPrisma().order.findUnique({ where: { id: orderId }, select: { event: { select: { venue: { select: { city: true } } } } } })
    return order?.event.venue.city ?? null
  } catch {
    return null
  }
}
import { sendOrderPurchaseOnce } from '../meta/capi-order'
import { hasUtm, utmFromMetadata } from '@/lib/attribution/utm'
import { after } from 'next/server'
import { Prisma, type PrismaClient } from '@prisma/client'

type FulfillKind = 'unpaid' | 'ignored' | 'issued' | 'oversell'

/**
 * Meta server Purchase, off the request path. It runs after the response (so retries never delay a
 * ticket email or the webhook reply) and never throws. Sending once is enforced in sendOrderPurchaseOnce.
 */
function fireCapiPurchase(orderId: string, session: {
  amount_total: number | null
  payment_intent: string | null
  metadata: Record<string, string>
}): void {
  const run = () => sendOrderPurchaseOnce(orderId, session).then(() => undefined, () => undefined)
  try {
    after(run)
  } catch {
    void run()
  }
}

/** Copies the UTM values captured at checkout onto the order. Never fails fulfillment. */
export async function recordOrderAttribution(orderId: string, metadata: Record<string, string>): Promise<void> {
  const utm = utmFromMetadata(metadata)
  if (!hasUtm(utm)) return
  try {
    await getPrisma().order.updateMany({
      where: { id: orderId, utmSource: null, utmMedium: null, utmCampaign: null },
      data: { utmSource: utm.utm_source ?? null, utmMedium: utm.utm_medium ?? null, utmCampaign: utm.utm_campaign ?? null },
    })
    // utm_content and utm_term are new columns (migration 20261216000000). Raw SQL so an order query can
    // never break if the migration has not been applied yet.
    await getPrisma().$executeRaw(Prisma.sql`
      UPDATE orders SET utm_content = ${utm.utm_content ?? null}, utm_term = ${utm.utm_term ?? null}
      WHERE id = ${orderId} AND utm_content IS NULL AND utm_term IS NULL`)
  } catch (error) {
    console.error(JSON.stringify({ level: 'error', msg: 'order_attribution_failed', error: error instanceof Error ? error.message.slice(0, 120) : 'unknown' }))
  }
}

function storedBuyer(session: SessionSnapshot, hold: { buyerEmail: string; buyerName: string; buyerPhone: string | null }): StoredBuyer {
  return buyerForOrder({
    email: hold.buyerEmail,
    holdName: hold.buyerName,
    holdPhone: hold.buyerPhone,
    metadata: session.metadata,
    stripeName: session.customerName,
  })
}

function orderMoney(charge: PricedOrder, totalCents: number) {
  return {
    faceCents: charge.faceCents,
    buyerFeeCents: charge.feeCents,
    discountCents: charge.discountCents,
    taxCents: 0,
    totalCents,
    promoCodeId: charge.promoCodeId,
  }
}

async function chargeForHolds(
  holds: { quantity: number; unitPriceCents: number; admits: number; ticketType: { isTable?: boolean | null } }[],
  metadata: Record<string, string>,
): Promise<PricedOrder> {
  const lines = holds.map((hold) => ({
    unitPriceCents: hold.unitPriceCents,
    quantity: hold.quantity,
    feeUnits: feeUnitsForHold(hold, hold.ticketType),
  }))
  const promoId = metadata.promo_code_id?.trim() ?? ''
  if (!promoId) return priceLines(lines, null)
  const promo = await getPrisma().promoCode.findUnique({ where: { id: promoId } })
  if (!promo) throw new Error(`Checkout names promo ${promoId}, which does not exist`)
  return priceLines(lines, promo)
}

/** One use per newly created paid order. Webhook retries find the order and skip this. */
async function consumePromoUse(tx: Tx, promoCodeId: string | null, enforce: boolean, eventId: string) {
  if (!promoCodeId) return
  await tx.$executeRaw`SELECT id FROM promo_codes WHERE id = ${promoCodeId} FOR UPDATE`
  const promo = await tx.promoCode.findUnique({ where: { id: promoCodeId } })
  if (!promo || (enforce && !promoIsRedeemable(promo, new Date(), eventId))) {
    if (enforce) throw new PromoUnavailable()
    return
  }
  await tx.promoCode.update({
    where: { id: promo.id },
    data: { usedCount: { increment: 1 } },
  })
}

function clerkLink(metadata: Record<string, string>) {
  const clerkUserId = clerkUserIdFromMetadata(metadata)
  return clerkUserId ? { clerkUserId } : {}
}

function buyerColumns(buyer: StoredBuyer, fallbackName: string, metadata: Record<string, string>) {
  return {
    email: buyer.email,
    name: buyer.name || fallbackName,
    phone: buyer.phone,
    buyerFirstName: buyer.buyerFirstName,
    buyerLastName: buyer.buyerLastName,
    buyerPhone: buyer.buyerPhone,
    buyerGender: buyer.buyerGender,
    ...clerkLink(metadata),
  }
}

async function ensureBuyer(
  db: Pick<PrismaClient, 'order'> | Tx,
  orderId: string,
  buyer: StoredBuyer,
  metadata: Record<string, string>,
) {
  const order = await db.order.findUnique({ where: { id: orderId } })
  if (!order) return
  const data: {
    buyerFirstName?: string
    buyerLastName?: string
    buyerPhone?: string
    buyerGender?: StoredBuyer['buyerGender']
    phone?: string
    clerkUserId?: string
  } = {}
  if (!order.buyerFirstName && buyer.buyerFirstName) data.buyerFirstName = buyer.buyerFirstName
  if (!order.buyerLastName && buyer.buyerLastName) data.buyerLastName = buyer.buyerLastName
  if (!order.buyerPhone && buyer.buyerPhone) data.buyerPhone = buyer.buyerPhone
  if (!order.buyerGender && buyer.buyerGender) data.buyerGender = buyer.buyerGender
  if (!order.phone && buyer.phone) data.phone = buyer.phone
  const clerkUserId = clerkUserIdFromMetadata(metadata)
  if (!order.clerkUserId && clerkUserId) data.clerkUserId = clerkUserId
  if (Object.keys(data).length === 0) return
  await db.order.update({ where: { id: orderId }, data })
}

async function nextPublicNumber(tx: Tx, sample: boolean): Promise<string> {
  return allocatePublicNumber(tx, sample)
}

function checkoutSessionId(session: SessionSnapshot): string | null {
  const id = session.id.trim()
  return id.length > 0 ? id : null
}

async function findExistingOrder(db: Pick<PrismaClient, 'order'> | Tx, session: SessionSnapshot) {
  if (session.payment_intent) {
    const byPayment = await db.order.findUnique({ where: { stripePaymentIntentId: session.payment_intent } })
    if (byPayment) return byPayment
  }
  const sessionId = checkoutSessionId(session)
  if (!sessionId) return null
  return db.order.findUnique({ where: { stripeCheckoutSessionId: sessionId } })
}

async function findHold(session: SessionSnapshot) {
  const prisma = getPrisma()
  const include = { ticketType: { select: { isTable: true } } }
  const sessionId = checkoutSessionId(session)
  if (sessionId) {
    const bySession = await prisma.inventoryHold.findFirst({
      where: { stripeCheckoutSessionId: sessionId },
      include,
    })
    if (bySession) return bySession
  }
  const holdId = session.metadata.hold_id
  if (!holdId) return null
  return prisma.inventoryHold.findUnique({ where: { id: holdId }, include })
}

export async function expireCheckoutSession(session: SessionSnapshot): Promise<void> {
  const hold = await findHold(session)
  if (!hold) {
    console.log(JSON.stringify({
      level: 'info',
      msg: 'ticket_hold_expiry_unknown',
      sessionId: session.id,
    }))
    return
  }
  const prisma = getPrisma()
  await prisma.$transaction(async (tx) => {
    await lockTicketType(tx, hold.ticketTypeId)
    if (!hold.stripeCheckoutSessionId) {
      const clash = await tx.inventoryHold.findFirst({ where: { stripeCheckoutSessionId: session.id } })
      if (!clash) {
        await tx.inventoryHold.update({
          where: { id: hold.id },
          data: { stripeCheckoutSessionId: session.id },
        })
      }
    }
    await tx.inventoryHold.updateMany({
      where: { id: hold.id, status: 'active', expiryReceivedAt: null },
      data: { expiryReceivedAt: new Date() },
    })
    await releaseSignaledHolds(tx, hold.ticketTypeId)
  })
}

export async function fulfillPaidSession(
  session: SessionSnapshot,
  deps: { payments: TicketPayments; sender: EmailSender },
): Promise<{ kind: FulfillKind; orderId?: string }> {
  if (session.payment_status !== 'paid') return { kind: 'unpaid' }
  const hold = await findHold(session)
  if (!hold) {
    if (!session.metadata.hold_id) return { kind: 'ignored' }
    throw new Error(`Paid checkout ${session.id} names hold ${session.metadata.hold_id}, which does not exist`)
  }
  if (!session.payment_intent) {
    throw new Error(`Paid checkout ${session.id} has no payment intent`)
  }
  const face = hold.quantity * hold.unitPriceCents
  const charge = await chargeForHolds([hold], session.metadata)
  const paidCents = session.amount_total ?? -1
  const buyer = storedBuyer(session, hold)
  const enforcePromo = session.metadata.channel === 'free'
  if (paidCents !== charge.totalCents || (session.currency ?? '').toLowerCase() !== 'usd') {
    throw new Error(
      `Checkout ${session.id} amount ${session.amount_total} ${session.currency} does not match the held price ${charge.totalCents} usd`,
    )
  }

  const prisma = getPrisma()
  let result: { kind: 'issued' | 'oversell'; orderId: string }
  try {
    result = await prisma.$transaction(async (tx) => {
      const existing = await findExistingOrder(tx, session)
      if (existing) {
        await ensureBuyer(tx, existing.id, buyer, session.metadata)
        return {
          kind: existing.failureReason === 'sold_out_at_payment' ? 'oversell' as const : 'issued' as const,
          orderId: existing.id,
        }
      }
      await lockTicketType(tx, hold.ticketTypeId)
      await releaseSignaledHolds(tx, hold.ticketTypeId)
      const tier = await tx.ticketType.findUniqueOrThrow({
        where: { id: hold.ticketTypeId },
        include: { event: true },
      })
      const others = await heldAdmissions(tx, tier.id, hold.id)
      const freshHold = await tx.inventoryHold.findUniqueOrThrow({ where: { id: hold.id } })
      // `others` excludes this hold, so an active hold still has its seats available.
      const remaining = tier.inventoryCap - tier.soldCount - others
      if (remaining < hold.admissions) {
        const order = await tx.order.create({
          data: {
            publicNumber: await nextPublicNumber(tx, tier.event.isSample),
            eventId: tier.eventId,
            email: buyer.email,
            name: buyer.name || hold.buyerName,
            phone: buyer.phone,
            buyerFirstName: buyer.buyerFirstName,
            buyerLastName: buyer.buyerLastName,
            buyerPhone: buyer.buyerPhone,
            buyerGender: buyer.buyerGender,
            ...clerkLink(session.metadata),
            status: 'cancelled',
            failureReason: 'sold_out_at_payment',
            ...orderMoney(charge, paidCents),
            stripeCheckoutSessionId: checkoutSessionId(session),
            stripePaymentIntentId: session.payment_intent,
            holdId: hold.id,
            paidAt: new Date(),
          },
        })
        if (freshHold.status === 'active') {
          await tx.inventoryHold.update({ where: { id: hold.id }, data: { status: 'released' } })
        }
        return { kind: 'oversell' as const, orderId: order.id }
      }

      await tx.$executeRaw`
        UPDATE ticket_types
        SET sold_count = sold_count + ${hold.admissions}
        WHERE id = ${tier.id}
      `
      const order = await tx.order.create({
        data: {
          publicNumber: await nextPublicNumber(tx, tier.event.isSample),
          eventId: tier.eventId,
          email: buyer.email,
          name: buyer.name || hold.buyerName,
          phone: buyer.phone,
          buyerFirstName: buyer.buyerFirstName,
          buyerLastName: buyer.buyerLastName,
          buyerPhone: buyer.buyerPhone,
            buyerGender: buyer.buyerGender,
            ...clerkLink(session.metadata),
            status: 'paid',
          ...orderMoney(charge, paidCents),
          stripeCheckoutSessionId: checkoutSessionId(session),
          stripePaymentIntentId: session.payment_intent,
          holdId: hold.id,
          paidAt: new Date(),
        },
      })
      const item = await tx.orderItem.create({
        data: {
          orderId: order.id,
          ticketTypeId: tier.id,
          quantity: hold.quantity,
          admits: hold.admits,
          unitPriceCents: hold.unitPriceCents,
          lineTotalCents: face,
        },
      })
      const count = hold.quantity * hold.admits
      if (count > 0) {
        await tx.ticket.createMany({
          data: Array.from({ length: count }, () => ({
            eventId: tier.eventId,
            orderId: order.id,
            orderItemId: item.id,
            ticketTypeId: tier.id,
            ownerEmail: hold.buyerEmail,
            ownerName: hold.buyerName,
            status: 'issued' as const,
            tokenVersion: 1,
          })),
        })
      }
      await consumePromoUse(tx, charge.promoCodeId, enforcePromo, tier.eventId)
      await tx.ticketEmail.create({
        data: {
          orderId: order.id,
          kind: 'tickets',
          status: 'pending',
          nextAttemptAt: new Date(),
        },
      })
      await tx.inventoryHold.update({
        where: { id: hold.id },
        data: {
          status: 'converted',
          stripeCheckoutSessionId: freshHold.stripeCheckoutSessionId ?? checkoutSessionId(session),
        },
      })
      return { kind: 'issued' as const, orderId: order.id }
    }, { timeout: 20_000, maxWait: 10_000 })
  } catch (error) {
    if (isUniqueConflict(error)) {
      const existing = await findExistingOrder(prisma, session)
      if (!existing) throw error
      await ensureBuyer(prisma, existing.id, buyer, session.metadata)
      result = {
        kind: existing.failureReason === 'sold_out_at_payment' ? 'oversell' : 'issued',
        orderId: existing.id,
      }
    } else if (isCapViolation(error)) {
      result = await recordOversellAfterCap(session, hold.id)
    } else {
      throw error
    }
  }

  if (result.kind === 'oversell') {
    if (paidCents > 0) await completeOversellRefund(result.orderId, deps.payments, deps.sender)
  } else {
    await recordOrderAttribution(result.orderId, session.metadata)
    // Before the email: a mail problem must never cost a FIFTY FRIDAYS guest their booking record.
    const ownsMarketing = await onOrderIssued(result.orderId, [hold.id])
    await ensureTicketEmail(result.orderId, 'tickets', deps.sender)
    // FIFTY FRIDAYS syncs contacts through its own consent-checked queue.
    if (!ownsMarketing) {
    void syncBuyerToLaylo({ email: hold.buyerEmail, name: hold.buyerName, phone: hold.buyerPhone })
    void orderCity(result.orderId).then((city) => syncBrevoContact({ email: hold.buyerEmail, firstName: hold.buyerName ?? '', lastName: '', phone: hold.buyerPhone, marketingOptIn: true, city }, { apiKey: process.env.BREVO_API_KEY, listId: process.env.BREVO_LIST_ID }))
    }
    fireCapiPurchase(result.orderId, session)
  }
  return result
}

export async function fulfillMultiTierSession(
  session: SessionSnapshot,
  deps: { payments: TicketPayments; sender: EmailSender },
): Promise<{ kind: FulfillKind; orderId?: string }> {
  if (session.payment_status !== 'paid') return { kind: 'unpaid' }
  const holdIds = (session.metadata.hold_ids ?? '').split(',').map((s) => s.trim()).filter(Boolean)
  if (holdIds.length === 0) return { kind: 'ignored' }
  if (!session.payment_intent) {
    throw new Error(`Paid multi-tier checkout ${session.id} has no payment intent`)
  }

  const prisma = getPrisma()
  const holds = await prisma.inventoryHold.findMany({
    where: { id: { in: holdIds } },
    include: { ticketType: { include: { event: true } } },
  })
  if (holds.length === 0) {
    throw new Error(`Paid multi-tier checkout ${session.id} names holds ${holdIds.join(',')} which do not exist`)
  }

  const charge = await chargeForHolds(holds, session.metadata)
  const paidCents = session.amount_total ?? -1
  const buyer = storedBuyer(session, holds[0])
  const enforcePromo = session.metadata.channel === 'free'
  if (paidCents !== charge.totalCents || (session.currency ?? '').toLowerCase() !== 'usd') {
    throw new Error(
      `Checkout ${session.id} amount ${session.amount_total} ${session.currency} does not match expected ${charge.totalCents} usd`,
    )
  }

  const event = holds[0].ticketType.event
  let result: { kind: 'issued' | 'oversell'; orderId: string }

  try {
    result = await prisma.$transaction(async (tx) => {
      const existing = await findExistingOrder(tx, session)
      if (existing) {
        await ensureBuyer(tx, existing.id, buyer, session.metadata)
        return {
          kind: existing.failureReason === 'sold_out_at_payment' ? 'oversell' as const : 'issued' as const,
          orderId: existing.id,
        }
      }

      // Lock all ticket types in a consistent order to avoid deadlocks
      const tierIds = Array.from(new Set(holds.map((h) => h.ticketTypeId))).sort()
      for (const tierId of tierIds) {
        await lockTicketType(tx, tierId)
        await releaseSignaledHolds(tx, tierId)
      }

      // Check capacity for every hold
      for (const hold of holds) {
        const tier = await tx.ticketType.findUniqueOrThrow({ where: { id: hold.ticketTypeId } })
        const others = await heldAdmissions(tx, tier.id, hold.id)
        const remaining = tier.inventoryCap - tier.soldCount - others
        if (remaining < hold.admissions) {
          const order = await tx.order.create({
            data: {
              publicNumber: await nextPublicNumber(tx, event.isSample),
              eventId: event.id,
              ...buyerColumns(buyer, holds[0].buyerName, session.metadata),
              status: 'cancelled',
              failureReason: 'sold_out_at_payment',
              ...orderMoney(charge, paidCents),
              stripeCheckoutSessionId: checkoutSessionId(session),
              stripePaymentIntentId: session.payment_intent,
              holdId: null,
              paidAt: new Date(),
            },
          })
          for (const h of holds) {
            if (h.status === 'active') {
              await tx.inventoryHold.update({ where: { id: h.id }, data: { status: 'released' } })
            }
          }
          return { kind: 'oversell' as const, orderId: order.id }
        }
      }

      // All tiers have capacity — issue tickets
      for (const hold of holds) {
        await tx.$executeRaw`
          UPDATE ticket_types SET sold_count = sold_count + ${hold.admissions} WHERE id = ${hold.ticketTypeId}
        `
      }

      const order = await tx.order.create({
        data: {
          publicNumber: await nextPublicNumber(tx, event.isSample),
          eventId: event.id,
          ...buyerColumns(buyer, holds[0].buyerName, session.metadata),
          status: 'paid',
          ...orderMoney(charge, paidCents),
          stripeCheckoutSessionId: checkoutSessionId(session),
          stripePaymentIntentId: session.payment_intent,
          holdId: null,
          paidAt: new Date(),
        },
      })

      for (const hold of holds) {
        const face = hold.quantity * hold.unitPriceCents
        const item = await tx.orderItem.create({
          data: {
            orderId: order.id,
            ticketTypeId: hold.ticketTypeId,
            quantity: hold.quantity,
            admits: hold.admits,
            unitPriceCents: hold.unitPriceCents,
            lineTotalCents: face,
          },
        })
        const count = hold.quantity * hold.admits
        if (count > 0) {
          await tx.ticket.createMany({
            data: Array.from({ length: count }, () => ({
              eventId: event.id,
              orderId: order.id,
              orderItemId: item.id,
              ticketTypeId: hold.ticketTypeId,
              ownerEmail: holds[0].buyerEmail,
              ownerName: holds[0].buyerName,
              status: 'issued' as const,
              tokenVersion: 1,
            })),
          })
        }
        await tx.inventoryHold.update({
          where: { id: hold.id },
          data: {
            status: 'converted',
            ...(checkoutSessionId(session) ? { stripeCheckoutSessionId: checkoutSessionId(session) } : {}),
          },
        })
      }

      await consumePromoUse(tx, charge.promoCodeId, enforcePromo, event.id)
      // A walk-up buyer who gave no email has a placeholder address. Nothing is ever mailed to it.
      if (!isDoorPlaceholderEmail(holds[0].buyerEmail)) {
        await tx.ticketEmail.create({
          data: { orderId: order.id, kind: 'tickets', status: 'pending', nextAttemptAt: new Date() },
        })
      }
      return { kind: 'issued' as const, orderId: order.id }
    }, { timeout: 20_000, maxWait: 10_000 })
  } catch (error) {
    if (isUniqueConflict(error)) {
      const existing = await findExistingOrder(prisma, session)
      if (!existing) throw error
      await ensureBuyer(prisma, existing.id, buyer, session.metadata)
      result = {
        kind: existing.failureReason === 'sold_out_at_payment' ? 'oversell' : 'issued',
        orderId: existing.id,
      }
    } else {
      throw error
    }
  }

  if (result.kind === 'oversell') {
    if (paidCents > 0) await completeOversellRefund(result.orderId, deps.payments, deps.sender)
  } else {
    await recordOrderAttribution(result.orderId, session.metadata)
    if (isDoorPlaceholderEmail(holds[0].buyerEmail)) return result
    // Before the email: a mail problem must never cost a FIFTY FRIDAYS guest their booking record.
    const ownsMarketing = await onOrderIssued(result.orderId, holdIds)
    await ensureTicketEmail(result.orderId, 'tickets', deps.sender)
    // FIFTY FRIDAYS syncs contacts through its own consent-checked queue.
    if (!ownsMarketing) {
    void syncBuyerToLaylo({ email: holds[0].buyerEmail, name: holds[0].buyerName, phone: holds[0].buyerPhone })
    void orderCity(result.orderId).then((city) => syncBrevoContact({ email: holds[0].buyerEmail, firstName: holds[0].buyerName ?? '', lastName: '', phone: holds[0].buyerPhone, marketingOptIn: true, city }, { apiKey: process.env.BREVO_API_KEY, listId: process.env.BREVO_LIST_ID }))
    }
    fireCapiPurchase(result.orderId, session)
  }
  return result
}

async function recordOversellAfterCap(session: SessionSnapshot, holdId: string) {
  const prisma = getPrisma()
  const hold = await prisma.inventoryHold.findUniqueOrThrow({ where: { id: holdId }, include: { ticketType: { include: { event: true } } } })
  const buyer = storedBuyer(session, hold)
  const existing = await findExistingOrder(prisma, session)
  if (existing) {
    await ensureBuyer(prisma, existing.id, buyer, session.metadata)
    return {
      kind: existing.failureReason === 'sold_out_at_payment' ? 'oversell' as const : 'issued' as const,
      orderId: existing.id,
    }
  }
  const charge = await chargeForHolds([hold], session.metadata)
  const paidCents = session.amount_total ?? charge.totalCents
  const order = await prisma.order.create({
    data: {
      publicNumber: await prisma.$transaction((tx) => nextPublicNumber(tx, hold.ticketType.event.isSample)),
      eventId: hold.ticketType.eventId,
      ...buyerColumns(buyer, hold.buyerName, session.metadata),
      status: 'cancelled',
      failureReason: 'sold_out_at_payment',
      ...orderMoney(charge, paidCents),
      stripeCheckoutSessionId: checkoutSessionId(session),
      stripePaymentIntentId: session.payment_intent,
      holdId: hold.id,
      paidAt: new Date(),
    },
  })
  return { kind: 'oversell' as const, orderId: order.id }
}

async function sessionForPaymentIntent(paymentIntent: PaymentIntentSnapshot): Promise<SessionSnapshot | null> {
  const holdIds = (paymentIntent.metadata.hold_ids || paymentIntent.metadata.hold_id || '')
    .split(',')
    .map((part) => part.trim())
    .filter(Boolean)
  if (holdIds.length === 0) return null
  const holds = await getPrisma().inventoryHold.findMany({ where: { id: { in: holdIds } } })
  const sessionIds = Array.from(new Set(holds.map((hold) => hold.stripeCheckoutSessionId).filter((id): id is string => Boolean(id))))
  const name = [paymentIntent.metadata.buyer_first_name, paymentIntent.metadata.buyer_last_name].filter(Boolean).join(' ')
  return {
    id: sessionIds.length === 1 ? sessionIds[0] : '',
    payment_status: 'paid',
    amount_total: paymentIntent.amount,
    currency: paymentIntent.currency,
    payment_intent: paymentIntent.id,
    metadata: paymentIntent.metadata,
    customerName: name || null,
  }
}

/** Same ticket issue as checkout.session.completed. A second event for the same PaymentIntent does not issue again. */
export async function fulfillPaymentIntentSucceeded(
  paymentIntent: PaymentIntentSnapshot,
  deps: { payments: TicketPayments; sender: EmailSender },
): Promise<{ kind: FulfillKind; orderId?: string }> {
  if (paymentIntent.status !== 'succeeded') return { kind: 'unpaid' }
  if (isCustomDoorPayment(paymentIntent.metadata)) return fulfillCustomDoorSale(paymentIntent, deps)
  const session = await sessionForPaymentIntent(paymentIntent)
  if (!session) return { kind: 'ignored' }
  if (session.metadata.hold_ids) return fulfillMultiTierSession(session, deps)
  if (session.metadata.hold_id) return fulfillPaidSession(session, deps)
  return { kind: 'ignored' }
}

/** Frees embedded holds after a failed or canceled PaymentIntent. Hosted Checkout keeps its own expiry. */
export async function releasePaymentIntentHolds(paymentIntent: PaymentIntentSnapshot): Promise<void> {
  const prisma = getPrisma()
  if (paymentIntent.id) {
    const order = await prisma.order.findUnique({ where: { stripePaymentIntentId: paymentIntent.id } })
    if (order && order.status !== 'cancelled') return
  }
  const holdIds = (paymentIntent.metadata.hold_ids || paymentIntent.metadata.hold_id || '')
    .split(',')
    .map((part) => part.trim())
    .filter(Boolean)
  const holds = await prisma.inventoryHold.findMany({
    where: {
      OR: [
        { stripePaymentIntentId: paymentIntent.id },
        ...(holdIds.length > 0 ? [{ id: { in: holdIds } }] : []),
      ],
    },
  })
  const tierIds = Array.from(new Set(holds.map((hold) => hold.ticketTypeId))).sort()
  await prisma.$transaction(async (tx) => {
    for (const tierId of tierIds) await lockTicketType(tx, tierId)
    for (const hold of holds) {
      if (hold.stripeCheckoutSessionId) continue
      await tx.inventoryHold.updateMany({
        where: { id: hold.id, status: 'active', stripeCheckoutSessionId: null },
        data: { status: 'released' },
      })
    }
  })
}

export function freePaymentIntentId(holdIds: string[]): string {
  const digest = crypto.createHash('sha256').update(holdIds.slice().sort().join(',')).digest('hex').slice(0, 24)
  return `pi_free_${digest}`
}

/** Issues a $0 promo order through the same hold transaction as a paid webhook. */
export async function fulfillFreeHolds(
  input: {
    holds: { id: string; buyerName: string }[]
    eventId: string
    metadata: Record<string, string>
    charge: PricedOrder
  },
  deps: { payments: TicketPayments; sender: EmailSender },
): Promise<{ ok: true; orderId: string; paymentIntentId: string } | { ok: false; status: number; error: string }> {
  const holdIds = input.holds.map((hold) => hold.id)
  const paymentIntentId = freePaymentIntentId(holdIds)
  const session: SessionSnapshot = {
    id: '',
    payment_status: 'paid',
    amount_total: input.charge.totalCents,
    currency: 'usd',
    payment_intent: paymentIntentId,
    metadata: {
      ...input.metadata,
      hold_ids: holdIds.join(','),
      event_id: input.eventId,
      channel: 'free',
      face_cents: String(input.charge.faceCents),
      fee_cents: String(input.charge.feeCents),
      total_cents: String(input.charge.totalCents),
      promo_code_id: input.charge.promoCodeId ?? '',
      discount_cents: String(input.charge.discountCents),
    },
    customerName: input.holds[0]?.buyerName ?? null,
  }
  try {
    const result = await fulfillMultiTierSession(session, deps)
    if (!result.orderId) return { ok: false, status: 500, error: 'Could not complete that order.' }
    return { ok: true, orderId: result.orderId, paymentIntentId }
  } catch (error) {
    if (error instanceof PromoUnavailable) return { ok: false, status: 409, error: error.message }
    throw error
  }
}
