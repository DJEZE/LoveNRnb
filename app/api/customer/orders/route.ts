import { NextRequest, NextResponse } from 'next/server'
import { getTokenFromCookie, getSessionCustomer } from '@/lib/customer/auth'
import { getPrisma } from '@/lib/tickets/db'

export const runtime = 'nodejs'

export async function GET(req: NextRequest) {
  const token = getTokenFromCookie(req.headers.get('cookie'))
  const customer = await getSessionCustomer(token)
  if (!customer) return NextResponse.json({ error: 'Not logged in' }, { status: 401 })

  const orders = await getPrisma().order.findMany({
    where: {
      OR: [
        { customerId: customer.id },
        { email: customer.email, status: 'paid' },
      ],
    },
    include: {
      event: { select: { id: true, name: true, slug: true, startsAt: true, heroImageUrl: true, venue: { select: { name: true, city: true, state: true } } } },
      items: { include: { ticketType: { select: { name: true } } } },
      tickets: { select: { id: true, status: true, ownerName: true, ticketType: { select: { name: true } } } },
    },
    orderBy: { createdAt: 'desc' },
    take: 50,
  })

  return NextResponse.json({ orders })
}
