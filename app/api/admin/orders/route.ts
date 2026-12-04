import { NextRequest, NextResponse } from 'next/server'
import { verifySession, SESSION_COOKIE } from '@/lib/admin/auth'
import { getPrisma } from '@/lib/tickets/db'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export async function GET(req: NextRequest) {
  const token = req.cookies.get(SESSION_COOKIE)?.value ?? ''
  if (!await verifySession(token)) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const { searchParams } = new URL(req.url)
  const eventId = searchParams.get('eventId')
  const status = searchParams.get('status')

  if (!eventId) return NextResponse.json({ error: 'eventId is required' }, { status: 400 })

  const orders = await getPrisma().order.findMany({
    where: {
      eventId,
      ...(status ? { status: status as never } : {}),
    },
    orderBy: { createdAt: 'desc' },
    include: {
      items: {
        include: { ticketType: { select: { name: true, kind: true } } },
      },
    },
    take: 500,
  })

  return NextResponse.json(orders)
}
