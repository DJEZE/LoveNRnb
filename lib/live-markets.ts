import { getPrisma } from '@/lib/tickets/db'

export type LiveMarket = {
  city: string
  state: string
  dateLabel: string
  startsAt: Date
  href: string
  cta: string
  description: string
}


const FALLBACK: (LiveMarket & { key: string })[] = [
  {
    key: 'new orleans',
    city: 'New Orleans',
    state: 'LA',
    startsAt: new Date('2027-02-27T12:00:00Z'),
    dateLabel: 'Feb 27, 2027',
    href: '/live/new-orleans',
    cta: 'Get Early Access',
    description: 'A celebration of 2000s vs. 2010s R&B with a special guest to be announced. The Concert & Party Experience comes to the culture capital of the South.',
  },
  {
    key: 'austin',
    city: 'Austin',
    state: 'TX',
    startsAt: new Date('2027-04-17T12:00:00Z'),
    dateLabel: 'Apr 17, 2027',
    href: '/live/austin',
    cta: 'Get Early Access',
    description: 'US vs. UK R&B. Two cultures, two sounds, one unforgettable night at Riviere Austin.',
  },
]


/** Upcoming LoveNRnB Live markets: published events first, static announcements only until their date passes. */
export async function loadLiveMarkets(now = new Date()): Promise<LiveMarket[]> {
  let fromDb: LiveMarket[] = []
  try {
    const events = await getPrisma().event.findMany({
      where: {
        status: 'published',
        confirmation: 'founder_confirmed',
        isSample: false,
        brand: 'lovenrnb',
        startsAt: { gte: new Date(now.getTime() - 6 * 60 * 60 * 1000) },
        NOT: { slug: { contains: 'sxsw' } },
      },
      select: { slug: true, name: true, description: true, startsAt: true, venue: { select: { city: true, state: true, timezone: true } } },
      orderBy: { startsAt: 'asc' },
      take: 12,
    })
    fromDb = events.map((e) => ({
      city: e.venue.city,
      state: e.venue.state,
      startsAt: e.startsAt,
      dateLabel: e.startsAt.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric', timeZone: e.venue.timezone }),
      href: `/e/${e.slug}`,
      cta: 'Get Tickets',
      description: e.description,
    }))
  } catch {
    fromDb = []
  }
  const covered = new Set(fromDb.map((m) => m.city.toLowerCase()))
  const fallback = FALLBACK
    .filter((m) => m.startsAt.getTime() > now.getTime() && !covered.has(m.key))
    .map(({ key: _key, ...m }) => m)
  return [...fromDb, ...fallback].sort((a, b) => a.startsAt.getTime() - b.startsAt.getTime())
}


