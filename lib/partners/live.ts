import type { EventSummary } from './metrics'

/** The fields the live monitor shows. Built from the same summary as the event page. */
export function livePayload(x: EventSummary, at = new Date()) {
  return {
    at: at.toISOString(),
    ticketsSold: x.ticketsSold,
    netCents: x.netCents,
    grossCents: x.grossCents,
    scanned: x.checkedIn,
    paidScanned: x.paidCheckedIn,
    freeScanned: x.freeCheckedIn,
    compScanned: x.compCheckedIn,
    unscanned: x.unscanned,
    admitted: x.admitted,
    capacity: x.capacity,
    checkinsOverTime: x.checkinsOverTime,
  }
}
export type LivePayload = ReturnType<typeof livePayload>
