import { NextRequest, NextResponse } from 'next/server'
import { verifySession, SESSION_COOKIE } from '@/lib/admin/auth'
import { getPrisma } from '@/lib/tickets/db'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export async function GET(req: NextRequest) {
  const token = req.cookies.get(SESSION_COOKIE)?.value ?? ''
  if (!await verifySession(token)) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const disputes = await getPrisma().dispute.findMany({
    orderBy: { createdAt: 'desc' },
    include: {
      order: {
        select: {
          publicNumber: true,
          email: true,
          name: true,
          totalCents: true,
          stripePaymentIntentId: true,
          event: { select: { name: true } },
        },
      },
    },
  })

  return NextResponse.json({ disputes })
}
