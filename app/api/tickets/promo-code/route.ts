import { NextRequest, NextResponse } from 'next/server'
import { rateLimited } from '@/lib/security/limit'
import { feeTicketCount, feeUnitsPerPurchase } from '@/lib/tickets/bundle'
import { loadAutoReleaseIds } from '@/lib/tickets/auto-release'
import { getPrisma } from '@/lib/tickets/db'
import { cartIsFreeOnly, priceLines, type PricedLine } from '@/lib/tickets/order-pricing'
import { FREE_TICKET_PROMO_ERROR, promoQuote } from '@/lib/tickets/promo'
import { shownVisibility } from '@/lib/tickets/visibility'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export async function POST(req: NextRequest) {
  try {
    const limited = await rateLimited(req, 'POST /api/tickets/promo-code', 30, 60 * 1000)
    if (limited) return limited
    const body = await req.json().catch(() => null) as {
      eventId?: string
      code?: string
      faceCents?: number
      feeUnits?: number
      items?: { ticketTypeId?: unknown; quantity?: unknown }[]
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

    const priced = Array.isArray(body.items) && body.items.length > 0
      ? await priceFromItems(body.eventId, body.items, promo)
      : priceFromFace(body.faceCents, body.feeUnits, promo)
    if (!priced.ok) return NextResponse.json({ error: priced.error }, { status: priced.status })

    return NextResponse.json({
      promoCodeId: promo.id,
      code: promo.code,
      discountType: promo.discountType,
      discountValue: promo.discountValue,
      discountCents: priced.discountCents,
      feeCents: priced.feeCents,
      totalCents: priced.totalCents,
    })
  } catch (error) {
    console.error(JSON.stringify({ level: 'error', msg: 'promo_code_validation_failed', error: error instanceof Error ? error.message : 'Unknown' }))
    return NextResponse.json({ error: 'Could not validate promo code.' }, { status: 500 })
  }
}

async function priceFromItems(
  eventId: string,
  items: { ticketTypeId?: unknown; quantity?: unknown }[],
  promo: { id: string; discountType: string; discountValue: number },
): Promise<{ ok: true; discountCents: number; feeCents: number; totalCents: number } | { ok: false; status: number; error: string }> {
  const parsed: { ticketTypeId: string; quantity: number }[] = []
  for (const item of items) {
    if (typeof item?.ticketTypeId !== 'string' || !item.ticketTypeId) {
      return { ok: false, status: 404, error: 'Ticket not found' }
    }
    if (!Number.isInteger(item.quantity) || Number(item.quantity) < 1) {
      return { ok: false, status: 400, error: 'Each quantity must be at least 1.' }
    }
    parsed.push({ ticketTypeId: item.ticketTypeId, quantity: Number(item.quantity) })
  }

  const tiers = await getPrisma().ticketType.findMany({
    where: { id: { in: parsed.map((item) => item.ticketTypeId) }, eventId },
  })
  const byId = new Map(tiers.map((tier) => [tier.id, tier]))
  const autoIds = await loadAutoReleaseIds(getPrisma(), tiers.map((tier) => tier.id))
  const now = new Date()
  const lines: PricedLine[] = []
  for (const item of parsed) {
    const tier = byId.get(item.ticketTypeId)
    if (!tier || shownVisibility(tier, autoIds.has(tier.id), now) === 'hidden') return { ok: false, status: 404, error: 'Ticket not found' }
    lines.push({
      unitPriceCents: tier.priceCents,
      quantity: item.quantity,
      feeUnits: feeTicketCount(item.quantity, feeUnitsPerPurchase(tier)),
    })
  }
  if (cartIsFreeOnly(lines)) return { ok: false, status: 409, error: FREE_TICKET_PROMO_ERROR }
  const charge = priceLines(lines, promo)
  return { ok: true, discountCents: charge.discountCents, feeCents: charge.feeCents, totalCents: charge.totalCents }
}

function priceFromFace(
  faceCents: number | undefined,
  feeUnits: number | undefined,
  promo: { discountType: string; discountValue: number },
): { ok: true; discountCents: number; feeCents: number; totalCents: number } | { ok: false; status: number; error: string } {
  const face = Number.isInteger(faceCents) ? faceCents! : 0
  if (face <= 0) return { ok: false, status: 409, error: FREE_TICKET_PROMO_ERROR }
  const units = Number.isInteger(feeUnits) && feeUnits! > 0 ? feeUnits! : 1
  const quote = promoQuote({ faceCents: face, feeUnits: units, promo })
  return { ok: true, discountCents: quote.discountCents, feeCents: quote.feeCents, totalCents: quote.totalCents }
}
