import type { DisputeSnapshot } from './stripe-events'
import { getPrisma } from './db'
import { returnAdmissions } from './inventory'
import { findOrder } from './refunds'

export async function applyDispute(
  dispute: DisputeSnapshot,
  type: 'charge.dispute.created' | 'charge.dispute.updated' | 'charge.dispute.closed',
): Promise<{ applied: boolean }> {
  const order = await findOrder(dispute.payment_intent, dispute.chargeId)
  if (!order) {
    console.log(JSON.stringify({
      level: 'info',
      msg: 'ticket_dispute_ignored',
      disputeId: dispute.id,
      reason: 'no_ticket_order',
    }))
    return { applied: false }
  }

  const prisma = getPrisma()
  await prisma.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT id FROM orders WHERE id = ${order.id} FOR UPDATE`
    if (dispute.chargeId && !order.stripeChargeId) {
      const clash = await tx.order.findUnique({ where: { stripeChargeId: dispute.chargeId } })
      if (!clash) {
        await tx.order.update({
          where: { id: order.id },
          data: { stripeChargeId: dispute.chargeId },
        })
      }
    }

    const evidenceDueAt = dispute.evidenceDueBy ? new Date(dispute.evidenceDueBy * 1000) : null
    const existing = await tx.dispute.findUnique({ where: { stripeDisputeId: dispute.id } })
    const row = existing ?? await tx.dispute.create({
      data: {
        orderId: order.id,
        stripeDisputeId: dispute.id,
        amountCents: dispute.amount,
        reason: dispute.reason,
        status: dispute.status,
        evidenceDueAt,
        outcome: type === 'charge.dispute.closed' ? dispute.status : null,
        ticketIds: [],
      },
    })
    if (existing) {
      await tx.dispute.update({
        where: { id: existing.id },
        data: {
          amountCents: dispute.amount,
          reason: dispute.reason,
          status: dispute.status,
          evidenceDueAt,
          outcome: type === 'charge.dispute.closed' ? dispute.status : existing.outcome,
        },
      })
    }

    const reason = `dispute:${dispute.id}`
    if (dispute.status === 'won') {
      await tx.ticket.updateMany({
        where: { orderId: order.id, status: 'void', voidReason: reason },
        data: { status: 'issued', voidedAt: null, voidReason: null },
      })
      const refunds = await tx.refund.count({ where: { orderId: order.id } })
      await tx.order.update({
        where: { id: order.id },
        data: { status: refunds > 0 ? 'partially_refunded' : 'paid' },
      })
      return
    }

    const voidable = await tx.ticket.findMany({
      where: { orderId: order.id, status: { in: ['issued', 'transferred'] } },
      select: { id: true },
    })
    if (voidable.length > 0) {
      await tx.ticket.updateMany({
        where: { id: { in: voidable.map((ticket) => ticket.id) } },
        data: { status: 'void', voidedAt: new Date(), voidReason: reason },
      })
      await tx.dispute.update({
        where: { id: row.id },
          data: { ticketIds: Array.from(new Set(row.ticketIds.concat(voidable.map((ticket) => ticket.id)))) },
      })
    }

    if (dispute.status === 'lost') {
      const current = await tx.dispute.findUniqueOrThrow({ where: { id: row.id } })
      if (!current.inventoryReturned) {
        const event = await tx.event.findUniqueOrThrow({ where: { id: order.eventId } })
        if (event.doorsAt > new Date()) {
          const voided = await tx.ticket.findMany({
            where: { orderId: order.id, voidReason: reason },
            select: { ticketTypeId: true },
          })
          const byType = new Map<string, number>()
          for (const ticket of voided) {
            byType.set(ticket.ticketTypeId, (byType.get(ticket.ticketTypeId) ?? 0) + 1)
          }
        for (const ticketTypeId of Array.from(byType.keys())) {
          await returnAdmissions(tx, ticketTypeId, byType.get(ticketTypeId) ?? 0)
        }
        }
        await tx.dispute.update({
          where: { id: row.id },
          data: { inventoryReturned: true, outcome: 'lost', status: dispute.status },
        })
      }
    }

    await tx.order.update({ where: { id: order.id }, data: { status: 'disputed' } })
  })

  return { applied: true }
}
