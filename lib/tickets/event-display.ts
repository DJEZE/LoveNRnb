import { EVENT_TIME_ZONE } from './zoned-time'

export function eventTagline(description: string, tagline?: string | null): string {
  const explicit = tagline?.trim()
  if (explicit) return explicit
  const line = description.split(/\r?\n/).map((part) => part.trim()).find(Boolean)
  return line ?? ''
}

/** Full description for the public about section. Blank and whitespace-only values hide it. */
export function eventAboutText(longDescription: string | null | undefined): string | null {
  const text = longDescription?.trim() ?? ''
  return text.length > 0 ? text : null
}

export function publicAddress(
  venue: { address?: string | null; city?: string | null; state?: string | null; postalCode?: string | null },
  options?: { hideAddress?: boolean },
): string | null {
  if (options?.hideAddress) return null
  const street = venue.address?.trim() ?? ''
  if (!street) return null
  const region = [venue.city, venue.state].map((part) => part?.trim() ?? '').filter(Boolean).join(', ')
  const postal = venue.postalCode?.trim() ?? ''
  const tail = [region, postal].filter(Boolean).join(' ')
  return tail ? `${street}, ${tail}` : street
}

/** The schema has no hide-address flag. A future boolean on the event object is honored. */
export function eventHidesAddress(event: object): boolean {
  return 'hideAddress' in event && (event as { hideAddress?: unknown }).hideAddress === true
}

export function formatEventSchedule(
  startsAt: string,
  endsAt: string | null,
): { date: string; time: string } {
  const timeZone = EVENT_TIME_ZONE
  const start = new Date(startsAt)
  const date = new Intl.DateTimeFormat('en-US', {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    timeZone,
  }).format(start)
  const timeFmt = new Intl.DateTimeFormat('en-US', {
    hour: 'numeric',
    minute: '2-digit',
    timeZone,
    timeZoneName: 'short',
  })
  const startTime = timeFmt.format(start)
  if (!endsAt) return { date, time: startTime }
  return { date, time: `${startTime} – ${timeFmt.format(new Date(endsAt))}` }
}
