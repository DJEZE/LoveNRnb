import { EVENT_TIME_ZONE } from './zoned-time'

export type CalendarEvent = {
  uid: string
  title: string
  description: string
  location: string
  startsAt: Date
  endsAt: Date | null
  url?: string
  stampedAt?: Date
  /** IANA zone for the venue. Missing or invalid values use America/Chicago. */
  timeZone?: string | null
}

type UsDstZone = {
  standardOffset: string
  daylightOffset: string
  standardName: string
  daylightName: string
}

/** Post-2007 US DST: second Sunday in March, first Sunday in November. */
const US_DST: Record<string, UsDstZone> = {
  'America/Chicago': { standardOffset: '-0600', daylightOffset: '-0500', standardName: 'CST', daylightName: 'CDT' },
  'America/New_York': { standardOffset: '-0500', daylightOffset: '-0400', standardName: 'EST', daylightName: 'EDT' },
  'America/Denver': { standardOffset: '-0700', daylightOffset: '-0600', standardName: 'MST', daylightName: 'MDT' },
  'America/Los_Angeles': { standardOffset: '-0800', daylightOffset: '-0700', standardName: 'PST', daylightName: 'PDT' },
}

function pad(value: number): string {
  return String(value).padStart(2, '0')
}

export function eventTimeZone(value: string | null | undefined): string {
  const zone = value?.trim() || EVENT_TIME_ZONE
  if (US_DST[zone]) return zone
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: zone }).format(0)
    return zone
  } catch {
    return EVENT_TIME_ZONE
  }
}

export function formatIcsUtc(date: Date): string {
  return (
    `${date.getUTCFullYear()}${pad(date.getUTCMonth() + 1)}${pad(date.getUTCDate())}` +
    `T${pad(date.getUTCHours())}${pad(date.getUTCMinutes())}${pad(date.getUTCSeconds())}Z`
  )
}

/** Local wall clock in `timeZone`, with no trailing Z. */
export function formatIcsWall(date: Date, timeZone: string): string {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone,
    hourCycle: 'h23',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  }).formatToParts(date)
  const pick = (type: string) => parts.find((part) => part.type === type)?.value ?? '00'
  const hour = pick('hour') === '24' ? '00' : pick('hour')
  return `${pick('year')}${pick('month')}${pick('day')}T${hour}${pick('minute')}${pick('second')}`
}

function zoneOffset(date: Date, timeZone: string): string {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone,
    hourCycle: 'h23',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  }).formatToParts(date)
  const pick = (type: string) => Number(parts.find((part) => part.type === type)?.value)
  let hour = pick('hour')
  if (hour === 24) hour = 0
  const asUtc = Date.UTC(pick('year'), pick('month') - 1, pick('day'), hour, pick('minute'), pick('second'))
  const minutes = Math.round((asUtc - date.getTime()) / 60_000)
  const sign = minutes >= 0 ? '+' : '-'
  const abs = Math.abs(minutes)
  return `${sign}${pad(Math.floor(abs / 60))}${pad(abs % 60)}`
}

function vtimezoneLines(timeZone: string, at: Date): string[] {
  const rule = US_DST[timeZone]
  if (rule) {
    return [
      'BEGIN:VTIMEZONE',
      `TZID:${timeZone}`,
      `X-LIC-LOCATION:${timeZone}`,
      'BEGIN:DAYLIGHT',
      `TZOFFSETFROM:${rule.standardOffset}`,
      `TZOFFSETTO:${rule.daylightOffset}`,
      `TZNAME:${rule.daylightName}`,
      'DTSTART:19700308T020000',
      'RRULE:FREQ=YEARLY;BYMONTH=3;BYDAY=2SU',
      'END:DAYLIGHT',
      'BEGIN:STANDARD',
      `TZOFFSETFROM:${rule.daylightOffset}`,
      `TZOFFSETTO:${rule.standardOffset}`,
      `TZNAME:${rule.standardName}`,
      'DTSTART:19701101T020000',
      'RRULE:FREQ=YEARLY;BYMONTH=11;BYDAY=1SU',
      'END:STANDARD',
      'END:VTIMEZONE',
    ]
  }
  const offset = zoneOffset(at, timeZone)
  return [
    'BEGIN:VTIMEZONE',
    `TZID:${timeZone}`,
    'BEGIN:STANDARD',
    `TZOFFSETFROM:${offset}`,
    `TZOFFSETTO:${offset}`,
    `TZNAME:${timeZone}`,
    'DTSTART:19700101T000000',
    'END:STANDARD',
    'END:VTIMEZONE',
  ]
}

function escapeIcsText(value: string): string {
  return value
    .replace(/\\/g, '\\\\')
    .replace(/\r\n|\n|\r/g, '\\n')
    .replace(/,/g, '\\,')
    .replace(/;/g, '\\;')
}

function foldLine(line: string): string {
  const bytes = new TextEncoder().encode(line)
  if (bytes.length <= 75) return line
  const decoder = new TextDecoder()
  const parts: string[] = []
  let start = 0
  let budget = 75
  while (start < bytes.length) {
    let end = Math.min(start + budget, bytes.length)
    while (end > start && (bytes[end] & 0b11000000) === 0b10000000) end -= 1
    if (end === start) end = Math.min(start + budget, bytes.length)
    parts.push(decoder.decode(bytes.subarray(start, end)))
    start = end
    budget = 74
  }
  return parts.map((part, index) => (index === 0 ? part : ` ${part}`)).join('\r\n')
}

export function calendarEnd(startsAt: Date, endsAt: Date | null): Date {
  if (endsAt && endsAt.getTime() > startsAt.getTime()) return endsAt
  return new Date(startsAt.getTime() + 3 * 60 * 60 * 1000)
}

/** Google Calendar template link. Wall times are in the venue zone (`ctz`). */
export function googleCalendarUrl(input: CalendarEvent): string {
  const end = calendarEnd(input.startsAt, input.endsAt)
  const timeZone = eventTimeZone(input.timeZone)
  const url = new URL('https://calendar.google.com/calendar/render')
  url.searchParams.set('action', 'TEMPLATE')
  url.searchParams.set('text', input.title)
  url.searchParams.set('dates', `${formatIcsWall(input.startsAt, timeZone)}/${formatIcsWall(end, timeZone)}`)
  url.searchParams.set('ctz', timeZone)
  url.searchParams.set('details', input.description)
  url.searchParams.set('location', input.location)
  return url.href
}

export function buildEventIcs(input: CalendarEvent): string {
  const end = calendarEnd(input.startsAt, input.endsAt)
  const stamp = input.stampedAt ?? new Date()
  const timeZone = eventTimeZone(input.timeZone)
  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//LoveNRnB//Events//EN',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    ...vtimezoneLines(timeZone, input.startsAt),
    'BEGIN:VEVENT',
    `UID:${escapeIcsText(input.uid)}`,
    `DTSTAMP:${formatIcsUtc(stamp)}`,
    `DTSTART;TZID=${timeZone}:${formatIcsWall(input.startsAt, timeZone)}`,
    `DTEND;TZID=${timeZone}:${formatIcsWall(end, timeZone)}`,
    `SUMMARY:${escapeIcsText(input.title)}`,
    `DESCRIPTION:${escapeIcsText(input.description)}`,
    `LOCATION:${escapeIcsText(input.location)}`,
  ]
  if (input.url && !/[\r\n]/.test(input.url)) lines.push(`URL:${input.url}`)
  lines.push('END:VEVENT', 'END:VCALENDAR')
  return `${lines.map(foldLine).join('\r\n')}\r\n`
}
