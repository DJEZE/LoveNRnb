import type { ChargeSnapshot } from './stripe-events'
import type { EmailSender } from './email'
import { ensureTicketEmail } from './email'
import { getPrisma, isUniqueConflict, type Tx } from './db'
import { returnAdmissions } from './inventory'
import type { TicketPayments } from './payments'

type Share = { ticketId: string; ticketTypeId: string; status: string; share: number }

function ticketShares(order: {
  items: { id: string; lineTotalCents: number }[]
  tickets: { id: string; orderItemId: string; ticketTypeId: string; status: string; issuedAt: Date }[]
}): Share[] {
  const shares: Share[] = []
  for (const item of order.items) {
    const tickets = order.tickets
      .filter((ticket) => ticket.orderItemId === item.id)
      .sort((a, b) => a.issuedAt.getTime() - b.issuedAt.getTime() || a.id.localeCompare(b.id))
    let allocated = 0
    tickets.forEach((ticket, index) => {
      const share = index === tickets.length - 1
        ? item.lineTotalCents - allocated
        : Math.floor(item.lineTotalCents / tickets.length)
      allocated += share
      shares.push({
        ticketId: ticket.id,
        ticketTypeId: ticket.ticketTypeId,
        status: ticket.status,
        share,
      })
    })
  }
  return shares
}

async function rememberRefund(tx: Tx, input: {
  orderId: string
  stripeRefundId: string
  amountCents: number
  reason: string
  source: string
}): Promise<void> {
  const existing = await tx.refund.findUnique({ where: { stripeRefundId: input.stripeRefundId } })
  if (existing) return
  await tx.refund.create({
    data: {
      orderId: input.orderId,
      stripeRefundId: input.stripeRefundId,
      amountCents: input.amountCents,
      ticketIds: [],
      reason: input.reason,
      source: input.source,
    },
  })
}

export async function applyChargeRefunded(charge: ChargeSnapshot): Promise<{ applied: boolean }> {
  const prisma = getPrisma()
  const order = await findOrder(charge.payment_intent, charge.id)
  if (!order) {
    console.log(JSON.stringify({
      level: 'info',
      msg: 'ticket_refund_ignored',
      chargeId: charge.id,
      reason: 'no_ticket_order',
    }))
    return { applied: false }
  }

  await prisma.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT id FROM orders WHERE id = ${order.id} FOR UPDATE`
    if (charge.id && order.stripeChargeId == null) {
      const clash = await tx.order.findUnique({ where: { stripeChargeId: charge.id } })
      if (!clash) {
        await tx.order.update({ where: { id: order.id }, data: { stripeChargeId: charge.id } })
      }
    }

    const real = charge.refunds.filter((refund) => refund.status !== 'failed' && refund.status !== 'canceled')
    if (real.length > 0) {
      await tx.refund.deleteMany({
        where: { orderId: order.id, stripeRefundId: `charge:${charge.id}:unitemized` },
      })
      for (const refund of real) {
        await rememberRefund(tx, {
          orderId: order.id,
          stripeRefundId: refund.id,
          amountCents: refund.amount,
          reason: 'Stripe refund',
          source: 'stripe',
        })
      }
    } else if (charge.amount_refunded > 0) {
      const unitemizedId = `charge:${charge.id}:unitemized`
      const existing = await tx.refund.findUnique({ where: { stripeRefundId: unitemizedId } })
      if (!existing) {
        await rememberRefund(tx, {
          orderId: order.id,
          stripeRefundId: unitemizedId,
          amountCents: charge.amount_refunded,
          reason: 'Stripe refund',
          source: 'stripe',
        })
      } else if (charge.amount_refunded > existing.amountCents) {
        await tx.refund.update({
          where: { id: existing.id },
          data: { amountCents: charge.amount_refunded },
        })
      }
    }

    const current = await tx.order.findUniqueOrThrow({
      where: { id: order.id },
      include: { items: true, tickets: true, refunds: true, event: true },
    })
    const refundedCents = current.refunds.reduce((sum, refund) => sum + refund.amountCents, 0)
    const shares = ticketShares(current)
    const already = shares
      .filter((share) => share.status === 'refunded')
      .reduce((sum, share) => sum + share.share, 0)
    const full = refundedCents >= current.totalCents && current.totalCents > 0
    const open = shares.filter((share) => share.status === 'issued' || share.status === 'transferred')
    const used = shares.filter((share) => share.status === 'checked_in')
    const candidates = full ? [...open, ...used] : open
    let covered = already
    const voided: Share[] = []
    for (const share of candidates) {
      if (!full && covered >= refundedCents) break
      if (!full && covered + share.share > refundedCents) continue
      await tx.ticket.update({
        where: { id: share.ticketId },
        data: { status: 'refunded', voidedAt: new Date(), voidReason: 'refund' },
      })
      voided.push(share)
      covered += share.share
    }

    if (current.event.doorsAt > new Date()) {
      const byType = new Map<string, number>()
      for (const share of voided) {
        byType.set(share.ticketTypeId, (byType.get(share.ticketTypeId) ?? 0) + 1)
      }
      for (const ticketTypeId of Array.from(byType.keys())) {
        await returnAdmissions(tx, ticketTypeId, byType.get(ticketTypeId) ?? 0)
      }
    }

    const stillGood = await tx.ticket.count({
      where: { orderId: order.id, status: { in: ['issued', 'transferred', 'checked_in'] } },
    })
    const status = refundedCents >= current.totalCents && stillGood === 0
      ? 'refunded'
      : refundedCents > 0
        ? 'partially_refunded'
        : current.status
    const voidedIds = voided.map((share) => share.ticketId)
    if (voidedIds.length > 0) {
      const prior = current.refunds[current.refunds.length - 1]
      if (prior) {
        await tx.refund.update({
          where: { id: prior.id },
          data: { ticketIds: Array.from(new Set(prior.ticketIds.concat(voidedIds))) },
        })
      }
    }
    await tx.order.update({ where: { id: order.id }, data: { status } })
  })

  return { applied: true }
}

export async function findOrder(paymentIntentId: string | null, chargeId: string | null) {
  const prisma = getPrisma()
  if (paymentIntentId) {
    const byPayment = await prisma.order.findUnique({ where: { stripePaymentIntentId: paymentIntentId } })
    if (byPayment) return byPayment
  }
  if (chargeId) return prisma.order.findUnique({ where: { stripeChargeId: chargeId } })
  return null
}

export async function completeOversellRefund(
  orderId: string,
  payments: TicketPayments,
  sender: EmailSender,
): Promise<void> {
  const prisma = getPrisma()
  const order = await prisma.order.findUnique({
    where: { id: orderId },
    include: { refunds: true },
  })
  if (!order || order.failureReason !== 'sold_out_at_payment') return
  if (!order.stripePaymentIntentId) {
    throw new Error(`Sold-out order ${order.publicNumber} has no payment intent to refund`)
  }
  if (order.refunds.length === 0) {
    const created = await payments.createRefund({
      paymentIntentId: order.stripePaymentIntentId,
      idempotencyKey: `oversell:${order.stripeCheckoutSessionId ?? order.stripePaymentIntentId}`,
    })
    try {
      await prisma.refund.create({
        data: {
          orderId: order.id,
          stripeRefundId: created.id,
          amountCents: order.totalCents,
          ticketIds: [],
          reason: 'Sold out before payment was confirmed',
          source: 'oversell',
        },
      })
    } catch (error) {
      if (!isUniqueConflict(error)) throw error
    }
  }
  if (order.status !== 'refunded') {
    await prisma.order.update({ where: { id: order.id }, data: { status: 'refunded' } })
  }
  await ensureTicketEmail(order.id, 'apology', sender)
}
