import { loadMobileEvents, type BrandKey } from '@/lib/mobile-events'
import { getPublicEventBySlug } from '@/lib/tickets/catalog'
import { publicFromCents } from '@/lib/tickets/offer'

type LoadEvent = typeof getPublicEventBySlug

/** True when a guest could buy (or claim) a ticket right now: the same test as the event page's buy button. */
async function hasTickets(slug: string, loadEvent: LoadEvent): Promise<boolean> {
  const event = await loadEvent(slug)
  return !!event && event.salesMode === 'onsale' && publicFromCents(event.tiers) !== null
}

/**
 * Brands with at least one upcoming event that has tickets left. Events are matched to brands exactly
 * as on the brand page (/api/mobile/brands/[key]).
 */
export async function brandsWithTickets(origin: string, fridaysLive: boolean, loadEvent: LoadEvent = getPublicEventBySlug): Promise<Set<BrandKey>> {
  const [events, fridays] = await Promise.all([loadMobileEvents(origin), fridaysLive ? loadMobileEvents(origin, true) : []])
  const slugs = new Map<BrandKey, string[]>()
  for (const e of [...events, ...fridays]) slugs.set(e.brandKey, [...(slugs.get(e.brandKey) ?? []), e.slug])
  const found = await Promise.all([...slugs].map(async ([key, list]) => {
    // Soonest first, stopping at the first one with tickets.
    for (const slug of list) if (await hasTickets(slug, loadEvent)) return key
    return null
  }))
  return new Set(found.filter((key): key is BrandKey => key !== null))
}
