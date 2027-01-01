import { NextRequest, NextResponse } from 'next/server'
import { rateLimited } from '@/lib/security/limit'
import { buyerFeeQuote } from '@/lib/tickets/buyer-fee'
import { feeTicketCount, feeUnitsPerPurchase } from '@/lib/tickets/bundle'
import { publicVisible, shownVisibility } from '@/lib/tickets/visibility'
import { loadAutoReleaseIds } from '@/lib/tickets/auto-release'
import { ConfigError } from '@/lib/tickets/config'
import { getPrisma } from '@/lib/tickets/db'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export async function POST(req: NextRequest) {
  try {
    const limited = await rateLimited(req, 'POST /api/tickets/quote', 60, 60 * 1000)
    if (limited) return limited
    const body = await req.json().catch(() => null) as {
      items?: { ticketTypeId?: unknown; quantity?: unknown }[]
    } | null
    const items = body?.items
    if (!Array.isArray(items) || items.length === 0 || items.length > 10) {
      return NextResponse.json({ error: 'Choose at least one ticket.' }, { status: 400 })
    }

    const parsed: { ticketTypeId: string; quantity: number }[] = []
    for (const item of items) {
      if (typeof item?.ticketTypeId !== 'string' || !item.ticketTypeId) {
        return NextResponse.json({ error: 'Ticket not found' }, { status: 404 })
      }
      if (!Number.isInteger(item.quantity) || Number(item.quantity) < 1) {
        return NextResponse.json({ error: 'Each quantity must be at least 1.' }, { status: 400 })
      }
      parsed.push({ ticketTypeId: item.ticketTypeId, quantity: Number(item.quantity) })
    }

    const prisma = getPrisma()
    const tiers = await prisma.ticketType.findMany({
      where: { id: { in: parsed.map((item) => item.ticketTypeId) } },
      include: { event: true },
    })
    const byId = new Map(tiers.map((tier) => [tier.id, tier]))
    const autoIds = await loadAutoReleaseIds(prisma, tiers.map((tier) => tier.id))
    const now = new Date()
    let subtotalCents = 0
    let ticketCount = 0
    let currency = 'usd'
    let eventId: string | null = null
    for (const item of parsed) {
      const tier = byId.get(item.ticketTypeId)
      if (!tier || !tier.isActive || !publicVisible(tier.kind) || shownVisibility(tier, autoIds.has(tier.id), now) === 'hidden') {
        return NextResponse.json({ error: 'Ticket not found' }, { status: 404 })
      }
      if (tier.event.status !== 'published' || tier.event.confirmation !== 'founder_confirmed') {
        return NextResponse.json({ error: 'Ticket not found' }, { status: 404 })
      }
      if (eventId && eventId !== tier.eventId) {
        return NextResponse.json({ error: 'Those tickets are not for the same event.' }, { status: 400 })
      }
      eventId = tier.eventId
      currency = tier.currency
      subtotalCents += tier.priceCents * item.quantity
      ticketCount += feeTicketCount(item.quantity, feeUnitsPerPurchase(tier))
    }

    const quote = buyerFeeQuote(subtotalCents, ticketCount)
    return NextResponse.json({ ...quote, currency })
  } catch (error) {
    if (error instanceof ConfigError) {
      return NextResponse.json({ error: error.message }, { status: 500 })
    }
    console.error(JSON.stringify({
      level: 'error',
      msg: 'ticket_quote_failed',
      error: error instanceof Error ? error.message : 'quote failed',
    }))
    return NextResponse.json({ error: 'Could not price that order.' }, { status: 500 })
  }
}
