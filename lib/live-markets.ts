import { notRecurring } from '@/lib/fiftyfridays/config'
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
    key: 'austin-feb-26',
    city: 'Austin',
    state: 'TX',
    startsAt: new Date('2027-02-26T12:00:00Z'),
    dateLabel: 'Feb 26, 2027',
    href: '/live/austin',
    cta: 'Get Early Access',
    description: 'Drake vs. Chris Brown at Twins Rooftop. Two icons. Countless hits. One unforgettable night.',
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
        AND: [{ NOT: { slug: { contains: 'sxsw' } } }, notRecurring],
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
  // A built-in announcement is dropped only when a published event covers the same city on (about) the
  // same day. Matching by city alone hid Austin's second date once any Austin event was published.
  const DAY = 36 * 60 * 60 * 1000
  const covered = (m: LiveMarket) =>
    fromDb.some((d) => d.city.toLowerCase() === m.city.toLowerCase() && Math.abs(d.startsAt.getTime() - m.startsAt.getTime()) < DAY)
  const fallback = FALLBACK
    .filter((m) => m.startsAt.getTime() > now.getTime() && !covered(m))
    .map(({ key: _key, ...m }) => m)
  return [...fromDb, ...fallback].sort((a, b) => a.startsAt.getTime() - b.startsAt.getTime())
}


