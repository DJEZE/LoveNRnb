import { NextResponse } from 'next/server'
import { auth } from '@clerk/nextjs/server'
import { orderAccessWhere } from '@/lib/accounts/access'
import { viewerForClerkUser } from '@/lib/accounts/sync'
import { getPrisma } from '@/lib/tickets/db'

export const runtime = 'nodejs'

export async function GET() {
  const { userId } = await auth()
  if (!userId) return NextResponse.json({ error: 'Not logged in' }, { status: 401 })
  const viewer = await viewerForClerkUser(userId)
  if (viewer.deleted) return NextResponse.json({ error: 'Not logged in' }, { status: 401 })

  const orders = await getPrisma().order.findMany({
    where: orderAccessWhere(viewer),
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
