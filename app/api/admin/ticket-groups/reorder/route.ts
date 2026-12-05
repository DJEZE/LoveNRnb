import { NextRequest, NextResponse } from 'next/server'
import { verifySession, SESSION_COOKIE } from '@/lib/admin/auth'
import { orderedTicketGroupIds } from '@/lib/admin/ticket-groups'
import { getPrisma } from '@/lib/tickets/db'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export async function POST(req: NextRequest) {
  const token = req.cookies.get(SESSION_COOKIE)?.value ?? ''
  if (!await verifySession(token)) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  const body = await req.json().catch(() => null) as { eventId?: string; ids?: unknown } | null
  if (!body?.eventId || !Array.isArray(body.ids) || body.ids.some((id) => typeof id !== 'string')) {
    return NextResponse.json({ error: 'Bad request' }, { status: 400 })
  }
  const prisma = getPrisma()
  const current = await prisma.ticketGroup.findMany({
    where: { eventId: body.eventId },
    select: { id: true },
  })
  const order = orderedTicketGroupIds(current.map((row) => row.id), body.ids as string[])
  if (!order) return NextResponse.json({ error: 'That group order is not valid.' }, { status: 400 })
  await prisma.$transaction(order.map((row) => prisma.ticketGroup.update({
    where: { id: row.id },
    data: { sortOrder: row.sortOrder },
  })))
  const groups = await prisma.ticketGroup.findMany({
    where: { eventId: body.eventId },
    orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }],
  })
  return NextResponse.json({ groups })
}
