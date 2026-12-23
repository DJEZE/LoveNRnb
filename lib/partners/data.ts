import { eventPhase, loadEventSummaries, loadVenueEvents, loadVenueFinance, type VenueEvent } from './metrics'
import { loadSettlements } from './store'

/** Everything for one venue, loaded fresh per request (no shared cache, so nothing can cross venues). */
export async function loadVenueData(venueId: string, venueCapacity: number | null) {
  const events = await loadVenueEvents(venueId)
  const summaries = await loadEventSummaries(events, venueCapacity)
  const [finance, settlements] = await Promise.all([loadVenueFinance(venueId, events, summaries), loadSettlements([venueId])])
  return { events, summaries, finance, settlements }
}

export type EventFilters = { phase?: string; series?: string; q?: string; from?: string; to?: string; month?: string; year?: string }

export function filterEvents(events: VenueEvent[], f: EventFilters, now = new Date()): VenueEvent[] {
  const q = f.q?.trim().toLowerCase()
  const from = f.from ? new Date(`${f.from}T00:00:00Z`) : null
  const to = f.to ? new Date(`${f.to}T23:59:59Z`) : null
  return events.filter((e) => {
    if (f.phase && f.phase !== 'all' && eventPhase(e, now) !== f.phase) return false
    if (f.series && (e.series ?? '') !== f.series) return false
    if (q && !e.name.toLowerCase().includes(q)) return false
    if (from && !Number.isNaN(from.getTime()) && e.startsAt < from) return false
    if (to && !Number.isNaN(to.getTime()) && e.startsAt > to) return false
    const local = new Intl.DateTimeFormat('en-CA', { timeZone: e.timeZone, year: 'numeric', month: '2-digit' }).format(e.startsAt)
    if (f.month && !local.startsWith(f.month)) return false
    if (f.year && !local.startsWith(f.year)) return false
    return true
  })
}

export function fmtDate(d: Date, timeZone: string) {
  return new Intl.DateTimeFormat('en-US', { timeZone, weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' }).format(d)
}
export function fmtTime(d: Date, timeZone: string) {
  return new Intl.DateTimeFormat('en-US', { timeZone, hour: 'numeric', minute: '2-digit' }).format(d)
}
export function monthKey(d: Date, timeZone: string) {
  return new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit' }).format(d).slice(0, 7)
}
export function pctLabel(v: number | null) {
  return v == null ? '—' : `${v}%`
}
