import { cityDates, type CalendarRow } from '@/lib/calendar'
import { listPublicEvents, type PublicEvent } from '@/lib/tickets/catalog'

/** Upcoming dates in a city (published events + announced dates), soonest first. Never throws. */
export async function loadCityDates(city: string): Promise<CalendarRow[]> {
  let events: PublicEvent[] = []
  try {
    events = await listPublicEvents()
  } catch (error) {
    console.error(JSON.stringify({ level: 'error', msg: 'city_dates_failed', city, error: error instanceof Error ? error.message.slice(0, 160) : 'unknown' }))
  }
  return cityDates(events, new Date(), city)
}
