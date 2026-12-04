import { NextRequest, NextResponse } from 'next/server'
import { verifySession, SESSION_COOKIE } from '@/lib/admin/auth'
import { optionalText } from '@/lib/admin/tickets'
import { formatAgePolicy, parseAgeMinimum } from '@/lib/tickets/age'
import { getPrisma } from '@/lib/tickets/db'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

async function auth(req: NextRequest) {
  const token = req.cookies.get(SESSION_COOKIE)?.value ?? ''
  return verifySession(token)
}

export async function GET(req: NextRequest, { params }: { params: { id: string } }) {
  if (!await auth(req)) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const event = await getPrisma().event.findUnique({
    where: { id: params.id },
    include: {
      venue: true,
      ticketTypes: { orderBy: { sortOrder: 'asc' } },
      ticketGroups: { orderBy: { sortOrder: 'asc' } },
      _count: { select: { orders: true, tickets: true } },
    },
  })
  if (!event) return NextResponse.json({ error: 'Not found' }, { status: 404 })
  return NextResponse.json(event)
}

export async function PATCH(req: NextRequest, { params }: { params: { id: string } }) {
  if (!await auth(req)) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const body = await req.json().catch(() => null) as Record<string, unknown> | null
  if (!body) return NextResponse.json({ error: 'Bad request' }, { status: 400 })

  const updateData: Record<string, unknown> = {}
  const textFields = ['name', 'slug', 'venueId', 'dresscode', 'termsAndConditions', 'flyerUrl', 'heroImageUrl', 'status', 'salesMode', 'feeMode']
  if ('ageMinimum' in body || 'agePolicy' in body) {
    const age = parseAgeMinimum('ageMinimum' in body ? body.ageMinimum : body.agePolicy)
    if (!age) return NextResponse.json({ error: 'Age must be 18+ or 21+.' }, { status: 400 })
    updateData.ageMinimum = age
    updateData.agePolicy = formatAgePolicy(age)
  }
  for (const key of textFields) {
    if (key in body) updateData[key] = body[key] ? String(body[key]).trim() : null
  }
  if ('description' in body) updateData.description = optionalText(body.description) ?? ''
  if ('startsAt' in body && body.startsAt) updateData.startsAt = new Date(String(body.startsAt))
  if ('endsAt' in body) updateData.endsAt = body.endsAt ? new Date(String(body.endsAt)) : null
  if ('doorsAt' in body && body.doorsAt) updateData.doorsAt = new Date(String(body.doorsAt))
  if ('admissionCap' in body) updateData.admissionCap = body.admissionCap ? Number(body.admissionCap) : null
  if ('isSample' in body) updateData.isSample = Boolean(body.isSample)
  if ('slug' in body && updateData.slug) {
    updateData.slug = String(updateData.slug).toLowerCase().replace(/[^a-z0-9-]/g, '-')
  }

  const event = await getPrisma().event.update({
    where: { id: params.id },
    data: updateData as never,
    include: { venue: true, ticketTypes: true },
  })

  return NextResponse.json(event)
}

export async function DELETE(req: NextRequest, { params }: { params: { id: string } }) {
  if (!await auth(req)) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const paidOrders = await getPrisma().order.count({
    where: { eventId: params.id, status: { in: ['paid', 'partially_refunded', 'disputed'] } },
  })
  if (paidOrders > 0) {
    return NextResponse.json({ error: 'Cannot delete an event with paid orders' }, { status: 409 })
  }

  await getPrisma().event.delete({ where: { id: params.id } })
  return NextResponse.json({ ok: true })
}
