import { availability } from '@/components/djeze/EventCard'
import { ticketUrl } from '@/lib/brands/djeze'
import { FF } from '@/lib/fiftyfridays/config'
import { publicFridays, publicNight, type PublicNight } from '@/lib/fiftyfridays/public'
import { displayHosts, hostedByLabel } from '@/lib/hosts/label'
import { listPublicEvents, type PublicEvent } from '@/lib/tickets/catalog'
import { FHG_ORIGIN, ownerForHost, ownerName, TICKETS, type OwnerSlug } from './brands'
import type { FhgSettings } from './settings'

export type SiteEvent = {
  id: string; slug: string; name: string; image: string | null; owners: OwnerSlug[]; hostedBy: string; startsAt: string; endsAt: string | null
  /** Calendar day at the venue, YYYY-MM-DD. */
  date: string; day: string; time: string; month: string; monthLabel: string; city: string; state: string; venue: string; address: string; age: string
  status: 'tickets' | 'rsvp' | 'sold_out' | 'info'; note: string; cta: string; href: string; priceCents: number | null; featured: boolean
}

/** One public event for the website, or null when it belongs to none of our brands. */
export function toSiteEvent(e: PublicEvent, featured = false): SiteEvent | null {
  const named = displayHosts(e.hosts, e.brand)
  // Our own brands are written the way the website writes them; other hosts keep their name.
  const spell = <T extends { slug: string; name: string }>(h: T): T => { const o = ownerForHost(h.slug); return o ? { ...h, name: ownerName(o) } : h }
  const hosts = { primary: named.primary ? spell(named.primary) : null, cohosts: named.cohosts.map(spell) }
  const owners = [...new Set([hosts.primary, ...hosts.cohosts].flatMap((h) => { const o = h ? ownerForHost(h.slug) : null; return o ? [o] : [] }))]
  if ((e.sites ?? []).includes('fiftyhospitality') && owners.length === 0) owners.push('fifty-hospitality')
  if (owners.length === 0) return null
  const tz = e.venue.timezone, d = new Date(e.startsAt)
  const f = (o: Intl.DateTimeFormatOptions, locale = 'en-US') => new Intl.DateTimeFormat(locale, { timeZone: tz, ...o }).format(d)
  const a = availability(e)
  const sxsw = /sxsw/i.test(e.name) && e.salesMode !== 'onsale'
  const status = a.soldOut ? 'sold_out' : a.label !== 'On sale' ? 'info' : a.from === 0 ? 'rsvp' : 'tickets'
  return {
    id: e.id, slug: e.slug, name: e.name, image: e.heroImageUrl, owners, hostedBy: hostedByLabel(hosts) ?? 'Hosted by Fifty Hospitality Group', startsAt: e.startsAt, endsAt: e.endsAt,
    date: f({ year: 'numeric', month: '2-digit', day: '2-digit' }, 'en-CA'), day: f({ weekday: 'short', month: 'short', day: 'numeric' }), time: f({ hour: 'numeric', minute: '2-digit' }), month: f({ year: 'numeric', month: '2-digit' }, 'en-CA').slice(0, 7), monthLabel: f({ month: 'long', year: 'numeric' }),
    city: e.venue.city, state: e.venue.state, venue: e.venue.name, address: e.venue.address, age: e.agePolicy, status,
    note: status === 'sold_out' ? 'Sold out' : status === 'rsvp' ? 'Free with RSVP' : status === 'tickets' ? (a.from ? `From $${(a.from / 100).toFixed(2)}` : 'On sale') : e.salesMode === 'onsale' ? 'On sale soon' : 'Official information',
    cta: status === 'tickets' ? 'Get Tickets' : status === 'rsvp' ? 'RSVP' : status === 'sold_out' ? 'Sold Out' : 'Event Info',
    href: sxsw ? `${TICKETS}/live/sxsw` : ticketUrl(e.slug, 'fiftyhospitality'), priceCents: a.from, featured,
  }
}

/** Published upcoming events of our brands, soonest first. Weekly Fridays are never in this list. */
export async function loadSiteEvents(s: FhgSettings, now = new Date()): Promise<SiteEvent[]> {
  const events = await listPublicEvents().catch(() => [] as PublicEvent[])
  return selectEvents(events, s, now)
}
export function selectEvents(events: PublicEvent[], s: FhgSettings, now: Date): SiteEvent[] {
  const off = new Set(Object.entries(s.brands).filter(([, b]) => b?.hidden).map(([k]) => k))
  return events
    .filter((e) => !e.isSample && !e.slug.startsWith('fiftyfridays-') && !s.events.hidden.includes(e.id) && new Date(e.endsAt ?? new Date(e.startsAt).getTime() + 6 * 3_600_000).getTime() > now.getTime())
    .map((e) => toSiteEvent(e, s.events.featured.includes(e.id)))
    .filter((e): e is SiteEvent => !!e && e.owners.some((o) => !off.has(o)))
    .sort((a, b) => a.startsAt.localeCompare(b.startsAt))
}

export type FridaySummary = { live: boolean; next: { date: string; label: string; short: string } | null; dates: { date: string; label: string; short: string; open: boolean; href: string }[]; href: string; venue: string; city: string; age: string }
const FF_LINK = `${FHG_ORIGIN}/fiftyfridays`
const tag = '?utm_source=fiftyhospitality&utm_medium=brand_site&utm_campaign=fiftyfridays'
/** One card for the whole weekly series: the next Friday, plus every open date for its own page. */
export async function loadFridays(now = new Date()): Promise<FridaySummary> {
  const { experience, fridays } = await publicFridays(now).catch(() => ({ experience: null, fridays: [] }))
  const dates = fridays.map((f) => ({ date: f.date, label: f.label, short: f.short, open: f.open, href: `${FF_LINK}/${f.date}${tag}` }))
  return { live: experience?.status === 'live', next: dates.find((d) => d.open) ?? null, dates, href: `${FF_LINK}${tag}`, venue: FF.venue.name, city: FF.venue.city, age: FF.agePolicy }
}

/** Doors, RSVP and section details for the next open Friday. */
export async function loadFridayNight(now = new Date()): Promise<PublicNight | null> {
  try {
    const next = (await publicFridays(now)).fridays.find((f) => f.open)
    return next ? await publicNight(next, now) : null
  } catch { return null }
}
