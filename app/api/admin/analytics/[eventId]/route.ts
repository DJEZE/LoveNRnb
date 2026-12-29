import { NextRequest, NextResponse } from 'next/server'
import { verifySession, SESSION_COOKIE } from '@/lib/admin/auth'
import { getPrisma } from '@/lib/tickets/db'
import { loadPageVisits } from '@/lib/admin/event-overview'
import { loadRevenueSplit } from '@/lib/admin/revenue'
import { doorReport } from '@/lib/staff/door-report'
import { loadTypeScanRules, loadTypeScanStats } from '@/lib/tickets/type-scan-window'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export async function GET(req: NextRequest, { params }: { params: Promise<{ eventId: string }> }) {
  const token = req.cookies.get(SESSION_COOKIE)?.value ?? ''
  if (!await verifySession(token)) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const { eventId } = await params
  const prisma = getPrisma()

  const [event, orders, refunds, tickets, ticketTypes] = await Promise.all([
    prisma.event.findUnique({ where: { id: eventId } }),
    prisma.order.findMany({
      where: { eventId, status: { in: ['paid', 'partially_refunded', 'refunded', 'disputed'] } },
      select: { totalCents: true, discountCents: true, status: true, faceCents: true },
    }),
    prisma.refund.findMany({
      where: { order: { eventId } },
      select: { amountCents: true },
    }),
    prisma.ticket.findMany({
      where: { eventId },
      select: { status: true, ticketTypeId: true },
    }),
    prisma.ticketType.findMany({
      where: { eventId },
      select: { id: true, name: true, inventoryCap: true, soldCount: true, admits: true },
    }),
  ])

  if (!event) return NextResponse.json({ error: 'Not found' }, { status: 404 })

  const paidOrders = orders.filter((o) => o.status !== 'failed')
  const grossRevenueCents = paidOrders.reduce((sum, o) => sum + o.totalCents, 0)
  const refundedCents = refunds.reduce((sum, r) => sum + r.amountCents, 0)
  const netRevenueCents = grossRevenueCents - refundedCents
  const checkIns = tickets.filter((t) => t.status === 'checked_in').length
  const totalAdmissions = tickets.filter((t) => t.status !== 'void' && t.status !== 'refunded').length

  const [scanRules, scanStats] = await Promise.all([
    loadTypeScanRules(prisma, ticketTypes.map((tt) => tt.id)),
    loadTypeScanStats(prisma, eventId),
  ])
  const nowMs = Date.now()
  const byTier = ticketTypes.map((tt) => {
    const tierTickets = tickets.filter((t) => t.ticketTypeId === tt.id)
    const sold = tierTickets.filter((t) => t.status !== 'void' && t.status !== 'refunded').length
    const tierOrders = paidOrders.filter(() => true)
    void tierOrders
    return {
      id: tt.id,
      name: tt.name,
      sold: tt.soldCount,
      admissions: tt.soldCount * tt.admits,
      capacity: tt.inventoryCap,
      remaining: Math.max(0, tt.inventoryCap - tt.soldCount),
      checkedIn: tierTickets.filter((t) => t.status === 'checked_in').length,
      void: sold,
      issued: sold,
      unredeemed: tierTickets.filter((t) => t.status === 'issued').length,
      // Still unused after the ticket type's entry window closed (the whole cutoff minute counts).
      expiredUnused: (() => {
        const rule = scanRules.get(tt.id)
        if (!rule?.cutoffAt || nowMs < Math.floor(rule.cutoffAt.getTime() / 60_000) * 60_000 + 60_000) return 0
        return tierTickets.filter((t) => t.status === 'issued').length
      })(),
      expiredAttempts: scanStats.get(tt.id)?.expiredAttempts ?? 0,
      notOpenAttempts: scanStats.get(tt.id)?.notOpenAttempts ?? 0,
      overrides: scanStats.get(tt.id)?.overrides ?? 0,
      restricted: scanRules.has(tt.id),
    }
  })

  const [visits, split] = await Promise.all([loadPageVisits(eventId), loadRevenueSplit(eventId)])
  return NextResponse.json({
    pageVisits: visits.pageVisits,
    visitsByLink: visits.byLink,
    ticketsSold: ticketTypes.reduce((s, tt) => s + tt.soldCount, 0),
    totalAdmissions,
    grossRevenueCents,
    netRevenueCents,
    refundedCents,
    ticketRevenueCents: split.ticketRevenueCents,
    ticketingFeesCents: split.ticketingFeesCents,
    taxCents: split.taxCents,
    grossCollectedCents: split.grossCollectedCents,
    checkIns,
    remainingCapacity: ticketTypes.reduce((s, tt) => s + Math.max(0, tt.inventoryCap - tt.soldCount), 0),
    byTier,
    sales: await doorReport(eventId),
  })
}
