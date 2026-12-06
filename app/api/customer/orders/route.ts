import { NextRequest, NextResponse } from 'next/server'
import { auth, currentUser } from '@clerk/nextjs/server'
import { getPrisma } from '@/lib/tickets/db'

export const runtime = 'nodejs'

export async function GET(req: NextRequest) {
  const { userId } = await auth()
  if (!userId) return NextResponse.json({ error: 'Not logged in' }, { status: 401 })

  const user = await currentUser()
  const email = user?.emailAddresses[0]?.emailAddress ?? ''

  const orders = await getPrisma().order.findMany({
    where: {
      OR: [
        { clerkUserId: userId },
        { email, status: 'paid' },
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
