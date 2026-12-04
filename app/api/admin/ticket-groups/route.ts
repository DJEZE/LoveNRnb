import { NextRequest, NextResponse } from 'next/server'
import { verifySession, SESSION_COOKIE } from '@/lib/admin/auth'
import { optionalText } from '@/lib/admin/tickets'
import { getPrisma } from '@/lib/tickets/db'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export async function POST(req: NextRequest) {
  const token = req.cookies.get(SESSION_COOKIE)?.value ?? ''
  if (!await verifySession(token)) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const body = await req.json().catch(() => null) as {
    eventId?: string
    name?: string
    description?: string
    sortOrder?: number
    isHidden?: boolean
  } | null
  const name = body?.name?.trim() ?? ''
  if (!body?.eventId || !name) {
    return NextResponse.json({ error: 'eventId and name are required' }, { status: 400 })
  }
  const event = await getPrisma().event.findUnique({ where: { id: body.eventId }, select: { id: true } })
  if (!event) return NextResponse.json({ error: 'Event not found' }, { status: 404 })

  const group = await getPrisma().ticketGroup.create({
    data: {
      eventId: body.eventId,
      name,
      description: optionalText(body.description),
      sortOrder: Number.isInteger(body.sortOrder) ? Number(body.sortOrder) : 0,
      isHidden: Boolean(body.isHidden),
    },
  })
  return NextResponse.json(group, { status: 201 })
}
