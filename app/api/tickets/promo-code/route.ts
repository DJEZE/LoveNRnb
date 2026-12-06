import { NextRequest, NextResponse } from 'next/server'
import { getPrisma } from '@/lib/tickets/db'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export async function POST(req: NextRequest) {
  try {
    const body = await req.json().catch(() => null) as {
      eventId?: string
      code?: string
      faceCents?: number
    } | null

    if (!body?.eventId || !body?.code) {
      return NextResponse.json({ error: 'Missing eventId or code.' }, { status: 400 })
    }

    const now = new Date()
    const promo = await getPrisma().promoCode.findFirst({
      where: {
        eventId: body.eventId,
        code: body.code.trim().toUpperCase(),
        isActive: true,
        OR: [{ startsAt: null }, { startsAt: { lte: now } }],
        AND: [{ OR: [{ expiresAt: null }, { expiresAt: { gte: now } }] }],
      },
    })

    if (!promo) {
      return NextResponse.json({ error: 'That promo code is not valid for this event.' }, { status: 404 })
    }

    if (promo.maxUses !== null && promo.usedCount >= promo.maxUses) {
      return NextResponse.json({ error: 'That promo code has reached its usage limit.' }, { status: 409 })
    }

    const faceCents = body.faceCents ?? 0
    let discountCents = 0
    if (promo.discountType === 'percent') {
      discountCents = Math.floor(faceCents * promo.discountValue / 100)
    } else {
      discountCents = Math.min(promo.discountValue, faceCents)
    }

    return NextResponse.json({
      promoCodeId: promo.id,
      code: promo.code,
      discountType: promo.discountType,
      discountValue: promo.discountValue,
      discountCents,
    })
  } catch (error) {
    console.error(JSON.stringify({ level: 'error', msg: 'promo_code_validation_failed', error: error instanceof Error ? error.message : 'Unknown' }))
    return NextResponse.json({ error: 'Could not validate promo code.' }, { status: 500 })
  }
}
