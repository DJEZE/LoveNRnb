import { NextRequest, NextResponse } from 'next/server'
import { verifySession, SESSION_COOKIE } from '@/lib/admin/auth'
import { getPrisma, isUniqueConflict } from '@/lib/tickets/db'
import { parsePromoWrite } from '@/lib/tickets/promo'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

async function auth(req: NextRequest) {
  const token = req.cookies.get(SESSION_COOKIE)?.value ?? ''
  return verifySession(token)
}

export async function GET(req: NextRequest) {
  if (!await auth(req)) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const eventId = new URL(req.url).searchParams.get('eventId')
  if (!eventId) return NextResponse.json({ error: 'eventId required' }, { status: 400 })

  const codes = await getPrisma().promoCode.findMany({
    where: { eventId },
    orderBy: { createdAt: 'desc' },
  })

  return NextResponse.json(codes)
}

export async function POST(req: NextRequest) {
  if (!await auth(req)) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const body = await req.json().catch(() => null) as {
    eventId?: unknown
    code?: unknown
    discountType?: unknown
    discountValue?: unknown
    maxUses?: unknown
    startsAt?: unknown
    expiresAt?: unknown
  } | null
  if (!body || typeof body.eventId !== 'string' || !body.eventId) {
    return NextResponse.json({ error: 'eventId is required.' }, { status: 400 })
  }

  const parsed = parsePromoWrite(body)
  if (!parsed.ok) return NextResponse.json({ error: parsed.error }, { status: 400 })

  const prisma = getPrisma()
  const event = await prisma.event.findUnique({ where: { id: body.eventId }, select: { id: true } })
  if (!event) return NextResponse.json({ error: 'Event not found.' }, { status: 400 })
  const taken = await prisma.promoCode.findFirst({
    where: { eventId: body.eventId, code: parsed.value.code },
    select: { id: true },
  })
  if (taken) return NextResponse.json({ error: 'That code already exists for this event.' }, { status: 409 })

  try {
    const promoCode = await prisma.promoCode.create({
      data: { eventId: body.eventId, ...parsed.value },
    })
    return NextResponse.json(promoCode, { status: 201 })
  } catch (error) {
    if (isUniqueConflict(error)) {
      return NextResponse.json({ error: 'That code already exists for this event.' }, { status: 409 })
    }
    throw error
  }
}

export async function PATCH(req: NextRequest) {
  if (!await auth(req)) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const body = await req.json().catch(() => null) as {
    id?: unknown
    code?: unknown
    discountType?: unknown
    discountValue?: unknown
    maxUses?: unknown
    startsAt?: unknown
    expiresAt?: unknown
    isActive?: unknown
  } | null
  if (!body || typeof body.id !== 'string' || !body.id) {
    return NextResponse.json({ error: 'id is required.' }, { status: 400 })
  }

  const prisma = getPrisma()
  const row = await prisma.promoCode.findUnique({ where: { id: body.id } })
  if (!row) return NextResponse.json({ error: 'Promo code not found.' }, { status: 404 })

  let isActive = row.isActive
  if ('isActive' in body && body.isActive !== undefined) {
    if (typeof body.isActive !== 'boolean') {
      return NextResponse.json({ error: 'isActive must be true or false.' }, { status: 400 })
    }
    isActive = body.isActive
  }

  const parsed = parsePromoWrite({
    code: body.code !== undefined ? body.code : row.code,
    discountType: body.discountType !== undefined ? body.discountType : row.discountType,
    discountValue: body.discountValue !== undefined ? body.discountValue : row.discountValue,
    maxUses: body.maxUses !== undefined ? body.maxUses : row.maxUses,
    startsAt: body.startsAt !== undefined ? body.startsAt : row.startsAt?.toISOString() ?? null,
    expiresAt: body.expiresAt !== undefined ? body.expiresAt : row.expiresAt?.toISOString() ?? null,
  })
  if (!parsed.ok) return NextResponse.json({ error: parsed.error }, { status: 400 })
  const taken = await prisma.promoCode.findFirst({
    where: { eventId: row.eventId, code: parsed.value.code, NOT: { id: row.id } },
    select: { id: true },
  })
  if (taken) return NextResponse.json({ error: 'That code already exists for this event.' }, { status: 409 })

  try {
    const updated = await prisma.promoCode.update({
      where: { id: row.id },
      data: { ...parsed.value, isActive },
    })
    return NextResponse.json(updated)
  } catch (error) {
    if (isUniqueConflict(error)) {
      return NextResponse.json({ error: 'That code already exists for this event.' }, { status: 409 })
    }
    throw error
  }
}

export async function DELETE(req: NextRequest) {
  if (!await auth(req)) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const id = new URL(req.url).searchParams.get('id')
  if (!id) return NextResponse.json({ error: 'id required' }, { status: 400 })

  const prisma = getPrisma()
  const row = await prisma.promoCode.findUnique({ where: { id } })
  if (!row) return NextResponse.json({ error: 'Promo code not found.' }, { status: 404 })

  const orders = await prisma.order.count({ where: { promoCodeId: id } })
  if (row.usedCount > 0 || orders > 0) {
    await prisma.promoCode.update({ where: { id }, data: { isActive: false } })
    return NextResponse.json({ ok: true, deactivated: true })
  }

  await prisma.promoCode.delete({ where: { id } })
  return NextResponse.json({ ok: true, deleted: true })
}
