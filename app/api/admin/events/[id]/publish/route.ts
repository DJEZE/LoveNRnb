import { NextRequest, NextResponse } from 'next/server'
import { verifySession, SESSION_COOKIE } from '@/lib/admin/auth'
import { getPrisma } from '@/lib/tickets/db'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export async function POST(req: NextRequest, { params }: { params: { id: string } }) {
  const token = req.cookies.get(SESSION_COOKIE)?.value ?? ''
  if (!await verifySession(token)) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const body = await req.json().catch(() => ({})) as { action?: string }
  const isUnpublish = body.action === 'unpublish'

  const event = await getPrisma().event.update({
    where: { id: params.id },
    data: isUnpublish
      ? { status: 'draft', salesMode: 'off', publishedAt: null }
      : {
          status: 'published',
          salesMode: 'onsale',
          publishedAt: new Date(),
        },
    include: { venue: true, ticketTypes: { orderBy: { sortOrder: 'asc' } } },
  })

  return NextResponse.json(event)
}
