import { NextRequest, NextResponse } from 'next/server'
import { verifySession, SESSION_COOKIE } from '@/lib/admin/auth'
import { getPrisma } from '@/lib/tickets/db'
import { ensureTicketEmail } from '@/lib/tickets/email'
import { ticketsIssuedPerPurchase } from '@/lib/tickets/bundle'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export async function POST(req: NextRequest) {
  const token = req.cookies.get(SESSION_COOKIE)?.value ?? ''
  const admin = await verifySession(token)
  if (!admin) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const body = await req.json().catch(() => null) as {
    eventId?: string
    ticketTypeId?: string
    quantity?: number
    name?: string
    email?: string
    reason?: string
  } | null

  if (!body?.eventId || !body.ticketTypeId || !body.name || !body.email || !body.quantity) {
    return NextResponse.json({ error: 'eventId, ticketTypeId, quantity, name, email are required' }, { status: 400 })
  }

  const qty = Number(body.quantity)
  if (!Number.isInteger(qty) || qty < 1 || qty > 50) {
    return NextResponse.json({ error: 'quantity must be 1–50' }, { status: 400 })
  }

  const prisma = getPrisma()
  const [event, ticketType] = await Promise.all([
    prisma.event.findUnique({ where: { id: body.eventId } }),
    prisma.ticketType.findUnique({ where: { id: body.ticketTypeId } }),
  ])

  if (!event) return NextResponse.json({ error: 'Event not found' }, { status: 404 })
  if (!ticketType || ticketType.eventId !== body.eventId) {
    return NextResponse.json({ error: 'Ticket type not found' }, { status: 404 })
  }

  const fakeSessionId = `comp_${Date.now()}_${Math.random().toString(36).slice(2)}`
  const rows = await prisma.$queryRaw<{ n: string }[]>`
    SELECT nextval('order_public_number_seq')::text AS n
  `
  const publicNumber = `${event.isSample ? 'SAMPLE' : 'LNR'}-${rows[0].n}`

  const order = await prisma.$transaction(async (tx) => {
    const order = await tx.order.create({
      data: {
        publicNumber,
        eventId: body.eventId!,
        email: body.email!.toLowerCase().trim(),
        name: body.name!.trim(),
        status: 'paid',
        faceCents: 0,
        buyerFeeCents: 0,
        discountCents: 0,
        taxCents: 0,
        totalCents: 0,
        stripeCheckoutSessionId: fakeSessionId,
        paidAt: new Date(),
      },
    })

    const item = await tx.orderItem.create({
      data: {
        orderId: order.id,
        ticketTypeId: body.ticketTypeId!,
        quantity: qty,
        admits: ticketsIssuedPerPurchase(ticketType),
        unitPriceCents: 0,
        lineTotalCents: 0,
      },
    })

    const count = qty * ticketsIssuedPerPurchase(ticketType)
    if (count > 0) {
      await tx.ticket.createMany({
        data: Array.from({ length: count }, () => ({
          eventId: body.eventId!,
          orderId: order.id,
          orderItemId: item.id,
          ticketTypeId: body.ticketTypeId!,
          ownerEmail: body.email!.toLowerCase().trim(),
          ownerName: body.name!.trim(),
          status: 'issued' as const,
          tokenVersion: 1,
        })),
      })

      await tx.$executeRaw`
        UPDATE ticket_types
        SET sold_count = sold_count + ${qty * ticketsIssuedPerPurchase(ticketType)}
        WHERE id = ${body.ticketTypeId}
      `
    }

    await tx.ticketEmail.create({
      data: { orderId: order.id, kind: 'tickets', status: 'pending', nextAttemptAt: new Date() },
    })

    return order
  })

  await ensureTicketEmail(order.id, 'tickets')

  return NextResponse.json({ ok: true, orderId: order.id, publicNumber })
}
