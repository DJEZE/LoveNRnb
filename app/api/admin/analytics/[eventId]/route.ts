import { NextRequest, NextResponse } from 'next/server'
import { verifySession, SESSION_COOKIE } from '@/lib/admin/auth'
import { getPrisma } from '@/lib/tickets/db'
import { doorReport } from '@/lib/staff/door-report'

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
    }
  })

  return NextResponse.json({
    ticketsSold: ticketTypes.reduce((s, tt) => s + tt.soldCount, 0),
    totalAdmissions,
    grossRevenueCents,
    netRevenueCents,
    refundedCents,
    checkIns,
    remainingCapacity: ticketTypes.reduce((s, tt) => s + Math.max(0, tt.inventoryCap - tt.soldCount), 0),
    byTier,
    sales: await doorReport(eventId),
  })
}
