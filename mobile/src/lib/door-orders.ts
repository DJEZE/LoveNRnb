import type { DoorOrder } from './api'

export type OrdersView = 'scanned' | 'not_scanned'
export type OrdersSort = 'recent' | 'name'
export type OrderStatus = 'all' | 'some' | 'none'

export function orderStatus(o: Pick<DoorOrder, 'scannedCount' | 'ticketCount'>): OrderStatus {
  if (o.scannedCount <= 0) return 'none'
  return o.scannedCount >= o.ticketCount ? 'all' : 'some'
}

/** The time that matters in each list: last scan for Scanned, purchase for Not scanned. */
export function orderTime(o: DoorOrder): string {
  return o.lastScannedAt ?? o.createdAt
}

/** One tab of the list: searched by name, email or order number, newest first or A to Z. */
export function visibleOrders(orders: DoorOrder[], view: OrdersView, query: string, sort: OrdersSort): DoorOrder[] {
  const needle = query.trim().toLowerCase().replace(/^#/, '')
  return orders
    .filter((o) => (o.scannedCount > 0) === (view === 'scanned'))
    .filter((o) => !needle || [o.buyerName, o.buyerEmail ?? '', o.orderNumber, ...o.tickets.map((t) => t.ownerName)].some((v) => v.toLowerCase().includes(needle)))
    .sort((a, b) => (sort === 'name' ? a.buyerName.localeCompare(b.buyerName) : 0) || orderTime(b).localeCompare(orderTime(a)))
}

/** "Nov 22, 1:04am" in the venue's time zone. */
export function shortWhen(iso: string, timeZone?: string): string {
  const d = new Date(iso)
  const date = d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone })
  const time = d.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', timeZone }).replace(/\s?([AP])M$/i, (_, h: string) => `${h.toLowerCase()}m`)
  return `${date}, ${time}`
}
