import type { PublicEvent } from '@/lib/tickets/catalog'

/** Fifty Hospitality: consumer nightlife brand. Social links stay empty until real handles are added here. */
export const FIFTY = {
  name: 'Fifty Hospitality',
  short: 'FIFTY',
  tagline: 'Nightlife. Hip-hop. The rooms that run the weekend.',
  accent: '#F3062D',
  logo: '/images/brands/5ifty-logo.png',
  contactEmail: 'tickets@lovenrnb.com',
  socials: [] as { label: string; href: string }[],
}

/** Events listed on Fifty Hospitality (its own events plus any an admin ticked "also list on"). Soonest first. */
export function fiftyEvents(events: PublicEvent[], now = new Date()): PublicEvent[] {
  return events
    .filter((e) => (e.sites ?? []).includes('fiftyhospitality') && !e.isSample && new Date(e.endsAt ?? e.startsAt).getTime() > now.getTime() - 6 * 3_600_000)
    .sort((a, b) => a.startsAt.localeCompare(b.startsAt))
}

/** Friday 00:00 through Sunday 23:59 of the current week, in Houston time. Mon–Thu shows the coming weekend. */
export function thisWeekend(events: PublicEvent[], now = new Date()): PublicEvent[] {
  const tz = 'America/Chicago'
  const local = (d: Date) => new Intl.DateTimeFormat('en-CA', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit' }).format(d)
  const dow = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].indexOf(new Intl.DateTimeFormat('en-US', { timeZone: tz, weekday: 'short' }).format(now))
  const toFri = (5 - dow + 7) % 7
  const start = dow === 6 || dow === 0 ? new Date(now.getTime() - (dow === 6 ? 1 : 2) * 86_400_000) : new Date(now.getTime() + toFri * 86_400_000)
  const days = [0, 1, 2].map((i) => local(new Date(start.getTime() + i * 86_400_000)))
  return events.filter((e) => days.includes(local(new Date(e.startsAt))))
}
