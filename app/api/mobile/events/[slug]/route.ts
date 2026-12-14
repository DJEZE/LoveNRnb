import { NextResponse } from 'next/server'
import { getPublicEventBySlug } from '@/lib/tickets/catalog'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export async function GET(_req: Request, { params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params
  const event = await getPublicEventBySlug(slug)
  if (!event) return NextResponse.json({ error: 'Event not found' }, { status: 404 })
  return NextResponse.json({
    slug: event.slug,
    name: event.name,
    startsAt: event.startsAt,
    venue: event.venue,
    tiers: event.tiers
      .filter((tier) => !tier.requiresAccessCode)
      .map((tier) => ({
        id: tier.id,
        name: tier.name,
        description: tier.description,
        priceCents: tier.priceCents,
        currency: tier.currency,
        admits: tier.admits,
        isTable: tier.isTable,
        minPerOrder: tier.minPerOrder,
        maxPerOrder: tier.maxPerOrder,
        selectable: tier.selectable,
        onSale: tier.onSale,
        reason: tier.reason,
      })),
  }, { headers: { 'Cache-Control': 'no-store' } })
}
