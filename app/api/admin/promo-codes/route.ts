import { NextRequest, NextResponse } from 'next/server'
import { verifySession, SESSION_COOKIE } from '@/lib/admin/auth'
import { getPrisma } from '@/lib/tickets/db'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

async function auth(req: NextRequest) {
  const token = req.cookies.get(SESSION_COOKIE)?.value ?? ''
  return verifySession(token)
}

export async function GET(req: NextRequest) {
  if (!await auth(req)) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const { searchParams } = new URL(req.url)
  const eventId = searchParams.get('eventId')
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
    eventId?: string
    code?: string
    discountType?: string
    discountValue?: number
    maxUses?: number | null
    startsAt?: string | null
    expiresAt?: string | null
  } | null

  if (!body?.eventId || !body.code || !body.discountType || body.discountValue === undefined) {
    return NextResponse.json({ error: 'eventId, code, discountType, discountValue are required' }, { status: 400 })
  }

  if (!['percent', 'fixed'].includes(body.discountType)) {
    return NextResponse.json({ error: 'discountType must be "percent" or "fixed"' }, { status: 400 })
  }

  const promoCode = await getPrisma().promoCode.create({
    data: {
      eventId: body.eventId,
      code: body.code.toUpperCase().trim(),
      discountType: body.discountType,
      discountValue: Number(body.discountValue),
      maxUses: body.maxUses ? Number(body.maxUses) : null,
      startsAt: body.startsAt ? new Date(body.startsAt) : null,
      expiresAt: body.expiresAt ? new Date(body.expiresAt) : null,
    },
  })

  return NextResponse.json(promoCode, { status: 201 })
}

export async function DELETE(req: NextRequest) {
  if (!await auth(req)) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const { searchParams } = new URL(req.url)
  const id = searchParams.get('id')
  if (!id) return NextResponse.json({ error: 'id required' }, { status: 400 })

  await getPrisma().promoCode.delete({ where: { id } })
  return NextResponse.json({ ok: true })
}
