import { zonedLocalToUtc } from '@/lib/tickets/zoned-time'
import { FF } from './config'

/** Calendar maths on plain "YYYY-MM-DD" dates, so daylight saving can never move a Friday. */
export function addDays(date: string, days: number): string {
  const d = new Date(`${date}T12:00:00Z`)
  d.setUTCDate(d.getUTCDate() + days)
  return d.toISOString().slice(0, 10)
}

export function localDate(now: Date, timeZone: string = FF.timeZone): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' }).format(now)
}

export const isFriday = (date: string) => new Date(`${date}T12:00:00Z`).getUTCDay() === 5

/**
 * The Fridays that should exist right now: from the current night through the booking window. Until 6 AM
 * Saturday it is still Friday night, so the night in progress stays the current one after midnight.
 */
export function bookingFridays(input: { now: Date; startDate: string; weeks: number; timeZone?: string }): string[] {
  const nightOf = localDate(new Date(input.now.getTime() - 6 * 3_600_000), input.timeZone)
  let first = nightOf > input.startDate ? nightOf : input.startDate
  while (!isFriday(first)) first = addDays(first, 1)
  return Array.from({ length: Math.max(0, input.weeks) }, (_, i) => addDays(first, i * 7))
}

/** Venue wall time on a Friday night → instant. Times before noon ("02:00") belong to the next morning. */
export function nightTime(date: string, hhmm: string, timeZone: string = FF.timeZone): Date {
  const day = hhmm < '12:00' ? addDays(date, 1) : date
  const at = zonedLocalToUtc(`${day}T${hhmm}`, timeZone)
  if (!at) throw new Error(`Bad time ${hhmm}`)
  return at
}

export function fridayLabel(date: string, style: 'long' | 'short' = 'long'): string {
  return new Intl.DateTimeFormat('en-US', style === 'long'
    ? { timeZone: 'UTC', weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' }
    : { timeZone: 'UTC', month: 'short', day: 'numeric' }).format(new Date(`${date}T12:00:00Z`))
}

/** "23:30" → "11:30 PM" */
export function clockLabel(hhmm: string): string {
  const [h, m] = hhmm.split(':').map(Number)
  return `${((h + 11) % 12) + 1}:${String(m).padStart(2, '0')} ${h < 12 ? 'AM' : 'PM'}`
}
