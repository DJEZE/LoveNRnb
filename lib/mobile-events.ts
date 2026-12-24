import { FF_EVENT_PREFIX, isFiftyFridaysSlug, notRecurring } from '@/lib/fiftyfridays/config'
import { loadExperience, openDates } from '@/lib/fiftyfridays/store'
import { displayHosts, hostedByLabel } from '@/lib/hosts/label'
import { loadEventHosts } from '@/lib/hosts/store'
import { getPrisma } from '@/lib/tickets/db'
import { absoluteUrl } from '@/lib/mobile-url'
import { publicEventUrl } from '@/lib/tickets/public-url'

export type BrandKey = 'live' | 'fest' | 'offthewall' | 'closequarterz' | 'baldkittyfridays' | 'fiftyfridays'

/**
 * Which brand page an event belongs to.
 * OffTheWall page = brand offthewall or collab (same as app/offthewall/events).
 * Fest page = Fest events and "Road to LoveNRnB Fest". Everything else is LoveNRnB Live.
 */
export function brandKeyForEvent(e: { name: string; slug: string; brand: string; hostSlugs?: string[] }): BrandKey {
  const text = `${e.name} ${e.slug}`
  if (isFiftyFridaysSlug(e.slug)) return 'fiftyfridays'
  // Bald Kitty Fridays: every DJEZE & Friends event, plus anything named Bald Kitty Fridays.
  if (e.hostSlugs?.includes('djeze-and-friends') || /bald[\s-]*kitty[\s-]*fridays?/i.test(text)) return 'baldkittyfridays'
  if (/close[\s-]*quarterz/i.test(text)) return 'closequarterz'
  if (e.brand === 'offthewall' || e.brand === 'collab') return 'offthewall'
  if (/fest|road[\s-]*to/i.test(text)) return 'fest'
  return 'live'
}

export function firstFlyer(value: string | null): string | null {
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

/** Same filter the public listing and /live use: published, founder confirmed, not sample, not over. */
/** `fridays` loads the FIFTY FRIDAYS nights for their own page in the app; every other list leaves them out. */
export async function loadMobileEvents(origin: string, fridays = false) {
  const fridayExp = fridays ? await loadExperience() : null
  const events = await getPrisma().event.findMany({
    where: {
      status: 'published',
      confirmation: 'founder_confirmed',
      isSample: false,
      ...(fridays ? { slug: { in: fridayExp ? openDates(fridayExp).map((d) => FF_EVENT_PREFIX + d) : [] } } : notRecurring),
      startsAt: { gte: new Date(Date.now() - 6 * 60 * 60 * 1000) },
    },
    select: {
      id: true,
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
  const hosts = await loadEventHosts(events.map((e) => e.id))
  return events.map((e) => {
    const shown = displayHosts(hosts.get(e.id), e.brand)
    return {
    slug: e.slug,
    name: e.name,
    description: e.description,
    startsAt: e.startsAt.toISOString(),
    doorsAt: e.doorsAt.toISOString(),
    agePolicy: e.agePolicy,
    imageUrl: absoluteUrl(e.heroImageUrl ?? firstFlyer(e.flyerUrl)),
    brand: e.brand,
    brandKey: brandKeyForEvent({ ...e, hostSlugs: [shown.primary?.slug, ...shown.cohosts.map((c) => c.slug)].filter((x): x is string => !!x) }),
    venue: e.venue,
    url: publicEventUrl(e.slug, origin),
    /** "Hosted by …" for cards and filters. Null when the event has no host yet. */
    hostedBy: hostedByLabel(shown),
    host: shown.primary ? { slug: shown.primary.slug, name: shown.primary.name } : null,
    }
  })
}
