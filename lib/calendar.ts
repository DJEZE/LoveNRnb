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
  /** ISO start time, for sorting. */
  startsAt: string
  city: string
  location: string
  venueName: string
  timeLabel: string
  actionLabel: string
  href: string
  /** Announced date with no ticket page yet: the button opens Laylo in a new tab. */
  external?: boolean
  /** Set on an announced date that belongs to another brand than LoveNRnB. */
  owner?: 'djeze-and-friends'
}

const LAYLO = 'https://laylo.com/lovenrnb_/X16P9f'

type Announced = {
  title: string
  brandLabel: string
  city: string
  state: string
  venueName: string
  /** Noon Central on the day, so the date reads the same in every US time zone. */
  startsAt: string
  /** Shown instead of the single date, e.g. a festival week. */
  dateLabelOverride?: string
  endsAt?: string
  laylo: string
  owner?: CalendarRow['owner']
}

/**
 * Dates listed on the site that have no ticket page yet. They show on the calendar with a button to
 * Laylo, and drop off on their own once a published event for the same city and day exists in admin.
 */
export const ANNOUNCED: Announced[] = [
  { title: 'DJEZE & Friends', brandLabel: 'DJEZE & Friends', city: 'Houston', state: 'TX', venueName: 'Bald Kitty', startsAt: '2027-02-19T18:00:00Z', laylo: 'https://laylo.com/lovenrnb_/m/sIogWr', owner: 'djeze-and-friends' },
  { title: 'Drake vs. Chris Brown', brandLabel: 'LoveNRnB Live', city: 'Austin', state: 'TX', venueName: 'Twins Rooftop', startsAt: '2027-02-26T18:00:00Z', laylo: LAYLO },
  { title: '2000s vs. 2010s R&B', brandLabel: 'LoveNRnB Live', city: 'New Orleans', state: 'LA', venueName: 'Empire', startsAt: '2027-02-27T18:00:00Z', laylo: 'https://laylo.com/lovenrnb_/m/MzCxxJ' },
  { title: 'LoveNRnB at SXSW 2027', brandLabel: 'LoveNRnB', city: 'Austin', state: 'TX', venueName: 'Official SXSW Music Showcase', startsAt: '2027-03-15T18:00:00Z', dateLabelOverride: 'Mar 15–21', endsAt: '2027-03-21T23:00:00Z', laylo: LAYLO },
  { title: 'Road to LoveNRnB Fest', brandLabel: 'LoveNRnB Live', city: 'Houston', state: 'TX', venueName: 'NOTO Houston', startsAt: '2027-04-03T18:00:00Z', laylo: LAYLO },
  { title: 'Drake vs. Kanye West', brandLabel: 'LoveNRnB Live', city: 'Philadelphia', state: 'PA', venueName: 'NOTO Philadelphia', startsAt: '2027-04-15T18:00:00Z', laylo: LAYLO },
  { title: 'US vs. UK R&B', brandLabel: 'LoveNRnB Live', city: 'Austin', state: 'TX', venueName: 'Riviere Austin', startsAt: '2027-04-17T18:00:00Z', laylo: LAYLO },
]

const DAY_MS = 36 * 60 * 60 * 1000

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
export function calendarMonths(events: PublicEvent[], now: Date, announced: Announced[] = ANNOUNCED): CalendarMonth[] {
  const upcoming = events.filter((event) => !event.isSample && isUpcoming(event, now))
  const rows: { at: number; row: CalendarRow }[] = []

  for (const event of upcoming) {
    const zone = event.venue.timezone || 'America/Chicago'
    const start = new Date(event.startsAt)
    rows.push({
      at: start.getTime(),
      row: {
        slug: event.slug,
        title: event.name,
        brandLabel: BRAND_LABELS[event.brand] ?? 'LoveNRnB',
        ...monthParts(start, zone),
        dateLabel: part(start, { month: 'short', day: 'numeric' }, zone),
        weekday: part(start, { weekday: 'short' }, zone),
        startsAt: event.startsAt,
        city: event.venue.city,
        location: [event.venue.city, event.venue.state].filter(Boolean).join(', '),
        venueName: event.venue.name,
        timeLabel: shortTime(start, zone),
        actionLabel: event.salesMode === 'registration_only' ? 'Early Access' : event.salesMode === 'off' ? 'Details' : 'Tickets',
        href: `/e/${event.slug}`,
      },
    })
  }

  for (const item of announced) {
    const start = new Date(item.startsAt)
    const end = new Date(item.endsAt ?? item.startsAt)
    if (end.getTime() + NO_END_GRACE_MS <= now.getTime()) continue
    const covered = upcoming.some((e) =>
      e.venue.city.toLowerCase() === item.city.toLowerCase() && Math.abs(new Date(e.startsAt).getTime() - start.getTime()) < DAY_MS)
    if (covered) continue
    const zone = 'America/Chicago'
    rows.push({
      at: start.getTime(),
      row: {
        slug: `announced-${item.city}-${item.startsAt}`.toLowerCase().replace(/[^a-z0-9-]+/g, '-'),
        title: item.title,
        brandLabel: item.brandLabel,
        ...monthParts(start, zone),
        dateLabel: item.dateLabelOverride ?? part(start, { month: 'short', day: 'numeric' }, zone),
        weekday: item.dateLabelOverride ? '' : part(start, { weekday: 'short' }, zone),
        startsAt: item.startsAt,
        city: item.city,
        location: `${item.city}, ${item.state}`,
        venueName: item.venueName,
        timeLabel: '',
        actionLabel: 'Early Access',
        href: item.laylo,
        external: true,
        ...(item.owner ? { owner: item.owner } : {}),
      },
    })
  }

  rows.sort((a, b) => a.at - b.at)
  const months: CalendarMonth[] = []
  for (const { row } of rows) {
    const last = months[months.length - 1]
    if (last && last.key === row.monthKey) last.rows.push(row)
    else months.push({ key: row.monthKey, label: row.monthLabel, rows: [row] })
  }
  return months
}

function monthParts(date: Date, zone: string): { monthKey: string; monthLabel: string } {
  return {
    monthKey: `${part(date, { year: 'numeric' }, zone)}-${part(date, { month: '2-digit' }, zone)}`,
    monthLabel: part(date, { month: 'long', year: 'numeric' }, zone),
  }
}

/** Every upcoming date in one city, soonest first: published events plus announced dates without tickets yet. */
export function cityDates(events: PublicEvent[], now: Date, city: string): CalendarRow[] {
  const wanted = city.trim().toLowerCase()
  return calendarMonths(events, now)
    .flatMap((month) => month.rows)
    .filter((row) => row.city.trim().toLowerCase() === wanted)
}

const NUMBER_WORDS = ['No', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten']

/** "One Night", "Two Nights", ... always matches how many dates the city really has. Empty for none. */
export function nightsHeadline(count: number): string {
  if (!Number.isFinite(count) || count < 1) return ''
  const word = count <= 10 ? NUMBER_WORDS[count] : String(count)
  return `${word} ${count === 1 ? 'Night' : 'Nights'}`
}
