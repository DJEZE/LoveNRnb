import type { PublicEvent } from '@/lib/tickets/catalog'

/** A night with no end time stays on the calendar for six hours after it starts. */
const NO_END_GRACE_MS = 6 * 60 * 60 * 1000

export type CalendarRow = {
  slug: string
  title: string
  brandLabel: string
  monthKey: string
  monthLabel: string
  dateLabel: string
  weekday: string
  location: string
  venueName: string
  timeLabel: string
  actionLabel: string
  href: string
}

export type CalendarMonth = { key: string; label: string; rows: CalendarRow[] }

const BRAND_LABELS: Record<PublicEvent['brand'], string> = {
  lovenrnb: 'LoveNRnB',
  offthewall: 'OffTheWall',
  collab: 'LoveNRnB × OffTheWall',
}

function part(date: Date, options: Intl.DateTimeFormatOptions, timeZone: string): string {
  return new Intl.DateTimeFormat('en-US', { ...options, timeZone }).format(date)
}

/** "8 PM", or "8:30 PM" when there are minutes. */
function shortTime(date: Date, timeZone: string): string {
  const text = part(date, { hour: 'numeric', minute: '2-digit' }, timeZone)
  return text.replace(':00', '')
}

export function isUpcoming(event: Pick<PublicEvent, 'startsAt' | 'endsAt'>, now: Date): boolean {
  const start = new Date(event.startsAt).getTime()
  if (!Number.isFinite(start)) return false
  const end = event.endsAt ? new Date(event.endsAt).getTime() : start + NO_END_GRACE_MS
  return (Number.isFinite(end) ? end : start + NO_END_GRACE_MS) > now.getTime()
}

/** Upcoming, public events only, soonest first, grouped by month in each venue's own time zone. */
export function calendarMonths(events: PublicEvent[], now: Date): CalendarMonth[] {
  const upcoming = events
    .filter((event) => !event.isSample && isUpcoming(event, now))
    .sort((a, b) => new Date(a.startsAt).getTime() - new Date(b.startsAt).getTime())
  const months: CalendarMonth[] = []
  for (const event of upcoming) {
    const zone = event.venue.timezone || 'America/Chicago'
    const start = new Date(event.startsAt)
    const year = part(start, { year: 'numeric' }, zone)
    const monthNumber = part(start, { month: '2-digit' }, zone)
    const row: CalendarRow = {
      slug: event.slug,
      title: event.name,
      brandLabel: BRAND_LABELS[event.brand] ?? 'LoveNRnB',
      monthKey: `${year}-${monthNumber}`,
      monthLabel: part(start, { month: 'long', year: 'numeric' }, zone),
      dateLabel: part(start, { month: 'short', day: 'numeric' }, zone),
      weekday: part(start, { weekday: 'short' }, zone),
      location: [event.venue.city, event.venue.state].filter(Boolean).join(', '),
      venueName: event.venue.name,
      timeLabel: shortTime(start, zone),
      actionLabel: event.salesMode === 'registration_only' ? 'Early Access' : event.salesMode === 'off' ? 'Details' : 'Tickets',
      href: `/e/${event.slug}`,
    }
    const last = months[months.length - 1]
    if (last && last.key === row.monthKey) last.rows.push(row)
    else months.push({ key: row.monthKey, label: row.monthLabel, rows: [row] })
  }
  return months
}
