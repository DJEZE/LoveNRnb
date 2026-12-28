import { DOOR_ORDER_STATUSES } from '@/lib/admin/door-list'
import { checkInTicket } from '@/lib/staff/door'
import { isDoorPlaceholderEmail } from '@/lib/staff/door-email'
import { getPrisma } from '@/lib/tickets/db'
import { publicGuestImage } from '@/lib/tickets/guestlist'
import type { Prisma } from '@prisma/client'

const LIVE_TICKETS = { status: { in: ['issued', 'checked_in'] } } satisfies Prisma.TicketWhereInput

export type StaffDoorOrder = {
  orderId: string
  orderNumber: string
  buyerName: string
  /** Null for a door sale where no email was given. */
  buyerEmail: string | null
  avatarUrl: string | null
  createdAt: string
  lastScannedAt: string | null
  ticketCount: number
  scannedCount: number
  tickets: { id: string; ownerName: string; tier: string; checkedIn: boolean; checkedInAt: string | null }[]
}

async function loadOrders(eventId: string, orderId?: string): Promise<StaffDoorOrder[]> {
  const live = { ...LIVE_TICKETS, eventId }
  const rows = await getPrisma().order.findMany({
    where: { ...(orderId ? { id: orderId } : {}), eventId, status: { in: [...DOOR_ORDER_STATUSES] }, tickets: { some: live } },
    orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
    select: {
      id: true, publicNumber: true, name: true, email: true, createdAt: true,
      customer: { select: { imageUrl: true } },
      tickets: {
        where: live,
        orderBy: [{ issuedAt: 'asc' }, { id: 'asc' }],
        select: { id: true, ownerName: true, status: true, checkedInAt: true, ticketType: { select: { name: true } } },
      },
    },
  })
  return rows.map((o) => {
    const scanned = o.tickets.filter((t) => t.status === 'checked_in')
    const last = Math.max(0, ...scanned.map((t) => t.checkedInAt?.getTime() ?? 0))
    return {
      orderId: o.id,
      orderNumber: o.publicNumber,
      buyerName: o.name,
      buyerEmail: isDoorPlaceholderEmail(o.email) ? null : o.email,
      avatarUrl: publicGuestImage(o.customer?.imageUrl),
      createdAt: o.createdAt.toISOString(),
      lastScannedAt: last > 0 ? new Date(last).toISOString() : null,
      ticketCount: o.tickets.length,
      scannedCount: scanned.length,
      tickets: o.tickets.map((t) => ({
        id: t.id,
        ownerName: t.ownerName || o.name,
        tier: t.ticketType.name,
        checkedIn: t.status === 'checked_in',
        checkedInAt: t.checkedInAt?.toISOString() ?? null,
      })),
    }
  })
}

/** Every paid order for the event with a usable ticket. Void, refunded and transferred-away tickets are left out. */
export async function listStaffDoorOrders(eventId: string): Promise<{ orders: StaffDoorOrder[]; timeZone: string }> {
  const [orders, event] = await Promise.all([
    loadOrders(eventId),
    getPrisma().event.findUnique({ where: { id: eventId }, select: { venue: { select: { timezone: true } } } }),
  ])
  return { orders, timeZone: event?.venue.timezone || 'America/Chicago' }
}

export type OrderCheckInResult =
  | { ok: true; order: StaffDoorOrder; checkedIn: string[]; message: string | null }
  | { ok: false; status: 404 | 409; error: string }

/**
 * Checks in one ticket, or every ticket still unused on an order, with the same rules as a QR scan. There is no
 * override here. A ticket that was already used just comes back as used.
 */
export async function checkInFromOrder(input: { eventId: string; ticketId?: string; orderId?: string; staffEmail: string | null }): Promise<OrderCheckInResult> {
  const tickets = await getPrisma().ticket.findMany({
    where: {
      eventId: input.eventId,
      ...LIVE_TICKETS,
      ...(input.ticketId ? { id: input.ticketId } : {}),
      order: { ...(input.orderId ? { id: input.orderId } : {}), eventId: input.eventId, status: { in: [...DOOR_ORDER_STATUSES] } },
    },
    orderBy: [{ issuedAt: 'asc' }, { id: 'asc' }],
    select: { id: true, orderId: true, tokenVersion: true, status: true },
  })
  if (tickets.length === 0) return { ok: false, status: 404, error: 'No valid ticket found for this event.' }

  const checkedIn: string[] = []
  let message: string | null = null
  for (const t of tickets) {
    if (t.status !== 'issued') continue
    const blocked = await checkInTicket({ ticketId: t.id, tokenVersion: t.tokenVersion, eventId: input.eventId, staffEmail: input.staffEmail, canOverride: false })
    if (!blocked) checkedIn.push(t.id)
    // Someone else scanning it a moment earlier is not a problem to report.
    else if (blocked.reason !== 'checked_in') message = blocked.message ?? (blocked.reason === 'scan_closed' ? 'Scanning is closed.' : 'This ticket could not be checked in.')
  }
  if (message && checkedIn.length === 0) return { ok: false, status: 409, error: message }
  const [order] = await loadOrders(input.eventId, tickets[0].orderId)
  if (!order) return { ok: false, status: 404, error: 'No valid ticket found for this event.' }
  return { ok: true, order, checkedIn, message }
}
