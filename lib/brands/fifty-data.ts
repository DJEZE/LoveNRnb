import type { FormEventOption, FormSection } from '@/components/fifty/RequestForm'
import { guestlistState, sectionsLeft } from '@/lib/nightlife/rules'
import { bookedBySection, guestlistHeadcount, loadSections, loadSettings } from '@/lib/nightlife/store'
import { listPublicEvents } from '@/lib/tickets/catalog'
import { fiftyEvents } from './fifty'

/** Fifty events plus what the guestlist and section forms need, all checked against the server's clock. */
export async function loadFiftyPageData(now = new Date()) {
  const events = fiftyEvents(await listPublicEvents().catch(() => []), now)
  const ids = events.map((e) => e.id)
  const [sections, booked] = await Promise.all([loadSections(ids), bookedBySection(ids)])
  const options: FormEventOption[] = await Promise.all(events.map(async (e) => {
    const state = guestlistState(await loadSettings(e.id), new Date(e.startsAt), now, await guestlistHeadcount(e.id))
    const when = new Intl.DateTimeFormat('en-US', { timeZone: e.venue.timezone, weekday: 'short', month: 'short', day: 'numeric' }).format(new Date(e.startsAt))
    return { id: e.id, label: `${when} · ${e.name} · ${e.venue.name}`, guestlistOpen: state.open, guestlistReason: state.reason }
  }))
  const formSections: FormSection[] = sections.filter((s) => s.active).map((s) => ({
    id: s.id, eventId: s.eventId, name: s.name, capacity: s.capacity, feeCents: s.reservationFeeCents, bottleMinCents: s.bottleMinimumCents,
    includedAdmissions: s.includedAdmissions, left: sectionsLeft(s, booked.get(s.id) ?? 0), birthdayFeeWaived: s.birthdayFeeWaived, conditions: s.conditions,
  }))
  return { events, options, sections: formSections }
}
