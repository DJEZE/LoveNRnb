import { NextResponse } from 'next/server'
import { getPrisma } from '@/lib/tickets/db'
import { publicEventUrl } from '@/lib/tickets/public-url'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export async function GET(req: Request) {
  const origin = new URL(req.url).origin
  const events = await getPrisma().event.findMany({
    where: {
      status: 'published',
      confirmation: 'founder_confirmed',
      isSample: false,
      startsAt: { gte: new Date(Date.now() - 6 * 60 * 60 * 1000) },
    },
    select: {
      slug: true,
      name: true,
      description: true,
      startsAt: true,
      doorsAt: true,
      agePolicy: true,
      flyerUrl: true,
      heroImageUrl: true,
      brand: true,
      venue: { select: { name: true, address: true, city: true, state: true, timezone: true } },
    },
    orderBy: { startsAt: 'asc' },
    take: 200,
  })
  return NextResponse.json(
    {
      events: events.map((e) => ({
        slug: e.slug,
        name: e.name,
        description: e.description,
        startsAt: e.startsAt.toISOString(),
        doorsAt: e.doorsAt.toISOString(),
        agePolicy: e.agePolicy,
        imageUrl: e.heroImageUrl ?? firstFlyer(e.flyerUrl),
        brand: e.brand,
        venue: e.venue,
        url: publicEventUrl(e.slug, origin),
      })),
    },
    { headers: { 'Cache-Control': 'public, s-maxage=60, stale-while-revalidate=300' } },
  )
}

function firstFlyer(value: string | null): string | null {
  if (!value) return null
  if (value.startsWith('[')) {
    try {
      const parsed: unknown = JSON.parse(value)
      const first = Array.isArray(parsed) ? parsed.find((v) => typeof v === 'string') : null
      return typeof first === 'string' ? first : null
    } catch {
      return null
    }
  }
  return value
}
