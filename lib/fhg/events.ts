import { availability } from '@/components/djeze/EventCard'
import { ticketUrl } from '@/lib/brands/djeze'
import { calendarMonths } from '@/lib/calendar'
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
  // DJEZE & Friends nights always say Get Tickets, even when the cheapest ticket is free.
  const djeze = owners.includes('djeze-and-friends')
  const status = a.soldOut ? 'sold_out' : a.label !== 'On sale' ? 'info' : a.from === 0 && !djeze ? 'rsvp' : 'tickets'
  return {
    id: e.id, slug: e.slug, name: e.name, image: e.heroImageUrl, owners, hostedBy: hostedByLabel(hosts) ?? 'Hosted by Fifty Hospitality Group', startsAt: e.startsAt, endsAt: e.endsAt,
    date: f({ year: 'numeric', month: '2-digit', day: '2-digit' }, 'en-CA'), day: f({ weekday: 'short', month: 'short', day: 'numeric' }), time: f({ hour: 'numeric', minute: '2-digit' }), month: f({ year: 'numeric', month: '2-digit' }, 'en-CA').slice(0, 7), monthLabel: f({ month: 'long', year: 'numeric' }),
    city: e.venue.city, state: e.venue.state, venue: e.venue.name, address: e.venue.address, age: e.agePolicy, status,
    note: status === 'sold_out' ? 'Sold out' : status === 'rsvp' ? 'Free with RSVP' : status === 'tickets' ? (a.from ? `From $${(a.from / 100).toFixed(2)}` : a.from === 0 ? 'Free tickets available' : 'On sale') : e.salesMode === 'onsale' ? 'On sale soon' : 'Official information',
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

export type CalendarEntry = { key: string; date: string; weekday: string; brand: string; title: string; location: string; venue: string; cta: string; href: string; slug: string; external: boolean; soldOut: boolean }
export type CalendarMonthList = { key: string; label: string; rows: CalendarEntry[] }
/** The same month by month list as lovenrnb.com/calendar, for our brands. The weekly Fridays series is one row, on its next open night. */
export function calendarList(all: PublicEvent[], s: FhgSettings, fridays: FridaySummary | null, now: Date): CalendarMonthList[] {
  const ours = new Map(selectEvents(all, s, now).map((e) => [e.slug, e]))
  const rows: { at: string; month: string; label: string; row: CalendarEntry }[] = calendarMonths(all, now).flatMap((m) => m.rows).flatMap((r) => {
    const e = ours.get(r.slug)
    // Announced dates have no ticket page yet. They are LoveNRnB nights unless they name another brand.
    if (!e && (!r.external || s.brands[r.owner ?? 'lovenrnb']?.hidden)) return []
    return [{ at: r.startsAt, month: r.monthKey, label: r.monthLabel, row: {
      key: r.slug, date: r.dateLabel, weekday: r.weekday, brand: e ? e.hostedBy.replace(/^Hosted by /, '') : r.brandLabel, title: r.title, location: r.location, venue: [r.venueName, r.timeLabel].filter(Boolean).join(' · '),
      cta: e?.cta ?? r.actionLabel, href: e?.href ?? r.href, slug: r.slug, external: !e, soldOut: e?.status === 'sold_out',
    } }]
  })
  if (fridays?.next) {
    const at = `${fridays.next.date}T18:00:00.000Z`
    rows.push({ at, month: at.slice(0, 7), label: new Date(at).toLocaleDateString('en-US', { month: 'long', year: 'numeric', timeZone: 'UTC' }), row: { key: 'fridays', date: fridays.next.short, weekday: 'Fri', brand: 'Every Friday', title: '5IFTY Fridays', location: `${fridays.city}, ${FF.venue.state}`, venue: fridays.venue, cta: 'RSVP', href: fridays.href, slug: 'fiftyfridays', external: false, soldOut: false } })
  }
  const months = new Map<string, CalendarMonthList>()
  for (const r of rows.sort((a, b) => Date.parse(a.at) - Date.parse(b.at))) {
    if (!months.has(r.month)) months.set(r.month, { key: r.month, label: r.label, rows: [] })
    months.get(r.month)!.rows.push(r.row)
  }
  return [...months.values()].sort((a, b) => a.key.localeCompare(b.key))
}

/** Doors, RSVP and section details for the next open Friday. */
export async function loadFridayNight(now = new Date()): Promise<PublicNight | null> {
  try {
    const next = (await publicFridays(now)).fridays.find((f) => f.open)
    return next ? await publicNight(next, now) : null
  } catch { return null }
}
