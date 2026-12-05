import { clsx, type ClassValue } from 'clsx'
import { parseISO, differenceInSeconds } from 'date-fns'
import { EVENT_TIME_ZONE } from '@/lib/tickets/zoned-time'

export function cn(...inputs: ClassValue[]) {
  return clsx(inputs)
}

function isDateOnly(isoString: string): boolean {
  return /^\d{4}-\d{2}-\d{2}$/.test(isoString)
}

/** Date-only strings stay on that calendar day. Instants are formatted in Central time. */
function formatStoredEventDate(isoString: string, options: Intl.DateTimeFormatOptions): string {
  if (isDateOnly(isoString)) {
    const [year, month, day] = isoString.split('-').map(Number)
    return new Intl.DateTimeFormat('en-US', { ...options, timeZone: 'UTC' }).format(new Date(Date.UTC(year, month - 1, day)))
  }
  return new Intl.DateTimeFormat('en-US', { ...options, timeZone: EVENT_TIME_ZONE }).format(new Date(isoString))
}

export function formatEventDate(isoString: string): string {
  return formatStoredEventDate(isoString, { month: 'long', day: 'numeric', year: 'numeric' })
}

export function formatEventDateShort(isoString: string): string {
  return formatStoredEventDate(isoString, { month: 'short', day: 'numeric' })
}

export function formatEventYear(isoString: string): string {
  return formatStoredEventDate(isoString, { year: 'numeric' })
}

export function getCountdownParts(targetISO: string): {
  days: number
  hours: number
  minutes: number
  seconds: number
  expired: boolean
} {
  const totalSeconds = differenceInSeconds(parseISO(targetISO), new Date())

  if (totalSeconds <= 0) {
    return { days: 0, hours: 0, minutes: 0, seconds: 0, expired: true }
  }

  const days = Math.floor(totalSeconds / 86400)
  const hours = Math.floor((totalSeconds % 86400) / 3600)
  const minutes = Math.floor((totalSeconds % 3600) / 60)
  const seconds = totalSeconds % 60

  return { days, hours, minutes, seconds, expired: false }
}

export function formatCountdownUnit(value: number): string {
  return value.toString().padStart(2, '0')
}

export function getAvailabilityLabel(available: number, total: number): {
  label: string
  urgent: boolean
} {
  const pct = available / total
  if (available === 0) return { label: 'Sold Out', urgent: false }
  if (pct <= 0.1 || available <= 10) return { label: `${available} left`, urgent: true }
  if (pct <= 0.25) return { label: 'Selling fast', urgent: true }
  return { label: 'Available', urgent: false }
}
