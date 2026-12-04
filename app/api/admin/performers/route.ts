import { NextRequest, NextResponse } from 'next/server'
import { verifySession, SESSION_COOKIE } from '@/lib/admin/auth'
import { getPrisma } from '@/lib/tickets/db'
import { parsePerformerInput } from '@/lib/tickets/performers'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export async function POST(req: NextRequest) {
  const token = req.cookies.get(SESSION_COOKIE)?.value ?? ''
  if (!await verifySession(token)) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const body = await req.json().catch(() => null) as { eventId?: string; name?: unknown; role?: unknown; photoUrl?: unknown; linkUrl?: unknown } | null
  if (!body?.eventId) return NextResponse.json({ error: 'Event is required.' }, { status: 400 })
  const parsed = parsePerformerInput(body)
  if (!parsed.ok) return NextResponse.json({ error: parsed.error }, { status: 400 })

  const prisma = getPrisma()
  const event = await prisma.event.findUnique({ where: { id: body.eventId }, select: { id: true } })
  if (!event) return NextResponse.json({ error: 'Event not found' }, { status: 404 })
  const last = await prisma.eventPerformer.findFirst({
    where: { eventId: body.eventId },
    orderBy: { sortOrder: 'desc' },
    select: { sortOrder: true },
  })
  const performer = await prisma.eventPerformer.create({
    data: {
      eventId: body.eventId,
      ...parsed.performer,
      sortOrder: (last?.sortOrder ?? -1) + 1,
    },
  })
  return NextResponse.json(performer, { status: 201 })
}
