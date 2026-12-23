import type { PublicEvent } from '@/lib/tickets/catalog'

/** DJEZE personal brand. Only verified facts — nothing here is invented. Edit this file to change copy. */
export const DJEZE = {
  name: 'DJEZE',
  legalName: 'Ugwueze Eze',
  roles: ['Founder', 'DJ', 'Curator', 'Entertainment executive', 'Creative entrepreneur'],
  photo: '/images/artists/djeze.jpg',
  logo: '/images/sponsors/DJEZELogo.png',
  instagram: 'https://www.instagram.com/djeze__',
  bookingEmail: 'eze@lovenrnb.com',
  stats: [
    { value: '100+', label: 'Events produced' },
    { value: '75,000+', label: 'Cumulative attendees' },
    { value: '4', label: 'Entertainment brands' },
  ],
  /** Verified accomplishments. More can be added in Admin → Website content (type: Accomplishment). */
  accomplishments: ['SXSW 2027 official showcase presenter'],
  residencies: [{ name: 'DJEZE & Friends', where: 'Bald Kitty · Houston, TX', cadence: 'Monthly', href: '/djeze/djeze-and-friends' }],
  ventures: [
    { name: 'LoveNRnB', blurb: 'R&B entertainment experiences, concerts and festivals.', href: 'https://www.lovenrnb.com' },
    { name: 'Fifty Hospitality', blurb: 'Nightlife and entertainment experiences.', href: null },
    { name: 'Off The Wall', blurb: 'Multi-genre nightlife experiences.', href: 'https://www.lovenrnb.com/offthewall' },
    { name: 'CloseQuarterz', blurb: 'Intimate artist and DJ sessions.', href: 'https://www.lovenrnb.com/closequarterz' },
    { name: 'DJEZE & Friends', blurb: 'Curated nightlife and DJ experiences.', href: '/djeze/djeze-and-friends' },
  ],
} as const

export const DJEZE_AND_FRIENDS = {
  hostSlug: 'djeze-and-friends',
  residency: { venue: 'Bald Kitty', city: 'Houston', state: 'TX', age: '21+', capacity: 350 },
  /** Scheduled 2027 residency dates at Bald Kitty (local dates). Each becomes a ticket link once its event is published. */
  dates2027: ['2027-01-08', '2027-02-19', '2027-03-12', '2027-04-09', '2027-05-14', '2027-06-11', '2027-07-09', '2027-08-13', '2027-09-10', '2027-10-08', '2027-11-12', '2027-12-10'],
}

/** The ticketing site. Links from brand sites always buy on LoveNRnB, tagged with where they came from. */
export function ticketUrl(slug: string, source: string): string {
  let origin = 'https://www.lovenrnb.com'
  try {
    const u = new URL(process.env.NEXT_PUBLIC_SITE_URL || origin)
    if (u.hostname === 'lovenrnb.com') u.hostname = 'www.lovenrnb.com'
    origin = u.origin
  } catch { /* keep default */ }
  return `${origin}/e/${encodeURIComponent(slug)}?utm_source=${encodeURIComponent(source)}&utm_medium=brand_site&utm_campaign=${encodeURIComponent(slug)}`
}

export function hostedBy(event: PublicEvent, slug: string): boolean {
  return event.hosts?.primary?.slug === slug || (event.hosts?.cohosts ?? []).some((h) => h.slug === slug)
}

/** DJEZE & Friends events, plus anything DJEZE is on the lineup for. Soonest first. */
export function djezeEvents(events: PublicEvent[], now = new Date()): { friends: PublicEvent[]; appearances: PublicEvent[] } {
  const upcoming = events.filter((e) => new Date(e.endsAt ?? e.startsAt).getTime() > now.getTime() - 6 * 3_600_000 && !e.isSample)
    .sort((a, b) => a.startsAt.localeCompare(b.startsAt))
  const friends = upcoming.filter((e) => hostedBy(e, DJEZE_AND_FRIENDS.hostSlug))
  const appearances = upcoming.filter((e) => friends.includes(e) || (e.sites ?? []).includes('djeze') || e.lineup.some((p) => /^dj\s?eze$/i.test(p.name.trim())))
  return { friends, appearances }
}

export function localDate(iso: string, timeZone: string): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(iso))
}

/** Pairs each scheduled residency date with its published event, if there is one. */
export function residencySchedule(friends: PublicEvent[], now = new Date()) {
  const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Chicago', year: 'numeric', month: '2-digit', day: '2-digit' }).format(now)
  return DJEZE_AND_FRIENDS.dates2027.filter((d) => d >= today).map((date) => ({
    date,
    event: friends.find((e) => localDate(e.startsAt, e.venue.timezone) === date) ?? null,
  }))
}
