export type CalendarEvent = {
  uid: string
  title: string
  description: string
  location: string
  startsAt: Date
  endsAt: Date | null
  url?: string
  stampedAt?: Date
}

function pad(value: number): string {
  return String(value).padStart(2, '0')
}

export function formatIcsUtc(date: Date): string {
  return (
    `${date.getUTCFullYear()}${pad(date.getUTCMonth() + 1)}${pad(date.getUTCDate())}` +
    `T${pad(date.getUTCHours())}${pad(date.getUTCMinutes())}${pad(date.getUTCSeconds())}Z`
  )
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

/** Google Calendar template link. Times are UTC, matching the .ics file. */
export function googleCalendarUrl(input: CalendarEvent): string {
  const end = calendarEnd(input.startsAt, input.endsAt)
  const url = new URL('https://calendar.google.com/calendar/render')
  url.searchParams.set('action', 'TEMPLATE')
  url.searchParams.set('text', input.title)
  url.searchParams.set('dates', `${formatIcsUtc(input.startsAt)}/${formatIcsUtc(end)}`)
  url.searchParams.set('details', input.description)
  url.searchParams.set('location', input.location)
  return url.href
}

export function buildEventIcs(input: CalendarEvent): string {
  const end = calendarEnd(input.startsAt, input.endsAt)
  const stamp = input.stampedAt ?? new Date()
  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//LoveNRnB//Events//EN',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    'BEGIN:VEVENT',
    `UID:${escapeIcsText(input.uid)}`,
    `DTSTAMP:${formatIcsUtc(stamp)}`,
    `DTSTART:${formatIcsUtc(input.startsAt)}`,
    `DTEND:${formatIcsUtc(end)}`,
    `SUMMARY:${escapeIcsText(input.title)}`,
    `DESCRIPTION:${escapeIcsText(input.description)}`,
    `LOCATION:${escapeIcsText(input.location)}`,
  ]
  if (input.url && !/[\r\n]/.test(input.url)) lines.push(`URL:${input.url}`)
  lines.push('END:VEVENT', 'END:VCALENDAR')
  return `${lines.map(foldLine).join('\r\n')}\r\n`
}
