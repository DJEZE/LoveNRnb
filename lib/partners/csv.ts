import { eventPhase, type EventSummary, type VenueEvent } from './metrics'
import type { EventFinance } from './metrics'
import type { Settlement } from './store'
import { SETTLEMENT_STATUS_LABEL } from './revenue'

/** CSV reports. Built only from venue-level aggregates: there is no column that could hold a buyer's details. */

function cell(v: unknown): string {
  const s = v == null ? '' : String(v)
  // Spreadsheet formula injection guard, then RFC 4180 quoting.
  const safe = /^[=+\-@\t\r]/.test(s) && !/^-?\d+(\.\d+)?$/.test(s) ? `'${s}` : s
  return /[",\n\r]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe
}

export function toCsv(head: string[], rows: unknown[][]): string {
  return [head, ...rows].map((r) => r.map(cell).join(',')).join('\r\n') + '\r\n'
}

const usd = (cents: number) => (cents / 100).toFixed(2)
const day = (d: Date, tz: string) => new Intl.DateTimeFormat('en-CA', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit' }).format(d)

export function eventsCsv(events: VenueEvent[], summaries: Map<string, EventSummary>): string {
  return toCsv(
    ['event', 'date', 'series', 'status', 'capacity', 'tickets_sold', 'paid_tickets', 'free_rsvps', 'comps', 'inventory_left', 'gross_usd', 'refunds_usd', 'net_usd', 'checked_in', 'admitted', 'pct_sold'],
    events.map((e) => {
      const x = summaries.get(e.id)
      return [e.name, day(e.startsAt, e.timeZone), e.series ?? '', eventPhase(e), x?.capacity ?? '', x?.ticketsSold ?? 0, x?.paidTickets ?? 0, x?.freeRsvps ?? 0, x?.compTickets ?? 0, x?.remaining ?? 0, usd(x?.grossCents ?? 0), usd(x?.refundCents ?? 0), usd(x?.netCents ?? 0), x?.checkedIn ?? 0, x?.admitted ?? 0, x?.soldPct ?? '']
    }),
  )
}

export function eventDetailCsv(event: VenueEvent, x: EventSummary): string {
  const types = toCsv(['ticket_type', 'class', 'price_usd', 'sold', 'remaining', 'checked_in', 'revenue_usd'], x.byTier.map((t) => [t.name, t.class, usd(t.priceCents), t.sold, t.remaining, t.checkedIn, usd(t.revenueCents)]))
  const daily = toCsv(['date', 'tickets', 'net_usd'], x.daily.map((d) => [d.day, d.tickets, usd(d.cents)]))
  const summary = toCsv(['event', 'date', 'tickets_sold', 'gross_usd', 'net_usd', 'refunds_usd', 'orders', 'checked_in', 'admitted', 'no_show_pct'], [[event.name, day(event.startsAt, event.timeZone), x.ticketsSold, usd(x.grossCents), usd(x.netCents), usd(x.refundCents), x.orders, x.checkedIn, x.admitted, x.noShowRate ?? '']])
  return `${summary}\r\n${types}\r\n${daily}`
}

export function attendanceCsv(events: VenueEvent[], summaries: Map<string, EventSummary>): string {
  return toCsv(
    ['event', 'date', 'tickets', 'checked_in', 'admitted', 'paid_checked_in', 'free_rsvps_checked_in', 'comps_checked_in', 'paid_checkin_pct', 'rsvp_conversion_pct', 'no_show_pct', 'capacity_used_pct'],
    events.map((e) => {
      const x = summaries.get(e.id)
      return [e.name, day(e.startsAt, e.timeZone), x?.ticketsSold ?? 0, x?.checkedIn ?? 0, x?.admitted ?? 0, x?.paidCheckedIn ?? 0, x?.freeCheckedIn ?? 0, x?.compCheckedIn ?? 0, x?.paidCheckinRate ?? '', x?.rsvpConversionRate ?? '', x?.noShowRate ?? '', x?.capacityUsedPct ?? '']
    }),
  )
}

export function revenueCsv(events: VenueEvent[], summaries: Map<string, EventSummary>, finance: Map<string, EventFinance>): string {
  return toCsv(
    ['event', 'date', 'month', 'agreement', 'gross_usd', 'refunds_usd', 'online_net_usd', 'door_net_usd', 'processing_fees_usd', 'reported_door_usd', 'reported_bar_usd', 'venue_share_usd', 'organizer_share_usd', 'bar_commission_usd', 'estimated_settlement_usd', 'direction'],
    events.map((e) => {
      const x = summaries.get(e.id)
      const f = finance.get(e.id)
      const est = f?.estimate
      return [
        e.name, day(e.startsAt, e.timeZone), day(e.startsAt, e.timeZone).slice(0, 7), f?.agreement ? `${f.agreement.name} v${f.agreement.version}` : '',
        usd(x?.grossCents ?? 0), usd(x?.refundCents ?? 0), usd(x?.onlineNetCents ?? 0), usd(x?.doorNetCents ?? 0),
        usd((f?.figures.onlineProcessingFeeCents ?? 0) + (f?.figures.doorProcessingFeeCents ?? 0)),
        usd(f?.figures.externalDoor.reduce((a, d) => a + d.cents, 0) ?? 0), usd(f?.figures.barSalesCents ?? 0),
        est ? usd(est.venueTicketShareCents) : '', est ? usd(est.organizerTicketShareCents) : '', est ? usd(est.barCommissionCents) : '',
        est ? usd(est.totalCents) : '', est ? (est.netToVenueCents >= 0 ? 'to_venue' : 'from_venue') : '',
      ]
    }),
  )
}

export function settlementsCsv(settlements: Settlement[], events: VenueEvent[]): string {
  const byId = new Map(events.map((e) => [e.id, e]))
  return toCsv(
    ['event', 'date', 'applicable_revenue_usd', 'venue_share_usd', 'organizer_share_usd', 'bar_commission_usd', 'adjustments_usd', 'settlement_usd', 'paying_party', 'receiving_party', 'status', 'paid_usd', 'settlement_date', 'payment_reference'],
    settlements.map((s) => {
      const e = byId.get(s.eventId)
      const r = s.snapshot.result
      return [
        e?.name ?? '', e ? day(e.startsAt, e.timeZone) : '', usd(r?.totalDistributableCents ?? 0), usd(r?.venueTicketShareCents ?? 0), usd(r?.organizerTicketShareCents ?? 0),
        usd(r?.barCommissionCents ?? 0), usd(r?.adjustmentCents ?? 0), usd(s.totalCents), s.payingParty, s.receivingParty, SETTLEMENT_STATUS_LABEL[s.status],
        usd(s.paidCents), s.settlementDate ? s.settlementDate.toISOString().slice(0, 10) : '', s.paymentReference ?? '',
      ]
    }),
  )
}
