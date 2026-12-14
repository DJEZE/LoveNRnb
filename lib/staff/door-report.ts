import { Prisma } from '@prisma/client'
import { getPrisma } from '@/lib/tickets/db'

export type DoorReport = {
  door: { orders: number; tickets: number; revenueCents: number }
  online: { orders: number; tickets: number; revenueCents: number }
  staff: { email: string; checkIns: number; doorOrders: number; doorTickets: number; doorRevenueCents: number }[]
}

const PAID = Prisma.sql`o.status IN ('paid','partially_refunded','refunded','disputed')`

/**
 * Door vs online sales for one event, plus check-ins and door sales per staff member.
 * Reads the new door_sales table. If it has not been created yet, door numbers are zero and
 * online is everything, so the existing analytics never break.
 */
export async function doorReport(eventId: string): Promise<DoorReport> {
  const prisma = getPrisma()
  const empty = { orders: 0, tickets: 0, revenueCents: 0 }
  try {
    // One row per order, with its ticket count, so revenue is never double counted.
    const orderRows = await prisma.$queryRaw<{ is_door: boolean; orders: bigint; tickets: bigint; revenue: bigint }[]>(Prisma.sql`
      SELECT (d.order_id IS NOT NULL) AS is_door,
             COUNT(*) AS orders,
             COALESCE(SUM(x.tickets), 0) AS tickets,
             COALESCE(SUM(o.total_cents), 0) AS revenue
      FROM orders o
      LEFT JOIN door_sales d ON d.order_id = o.id
      LEFT JOIN LATERAL (
        SELECT COUNT(*) AS tickets FROM tickets t WHERE t.order_id = o.id AND t.status NOT IN ('void','refunded')
      ) x ON TRUE
      WHERE o.event_id = ${eventId} AND ${PAID}
      GROUP BY (d.order_id IS NOT NULL)`)
    const pick = (door: boolean) => {
      const r = orderRows.find((row) => row.is_door === door)
      return r ? { orders: Number(r.orders), tickets: Number(r.tickets), revenueCents: Number(r.revenue) } : empty
    }
    const staffRows = await prisma.$queryRaw<{ email: string; check_ins: bigint; door_orders: bigint; door_tickets: bigint; door_revenue: bigint }[]>(Prisma.sql`
      SELECT s.email,
             COALESCE(c.n, 0) AS check_ins,
             COALESCE(d.orders, 0) AS door_orders,
             COALESCE(d.tickets, 0) AS door_tickets,
             COALESCE(d.revenue, 0) AS door_revenue
      FROM (
        SELECT checked_in_by AS email FROM tickets WHERE event_id = ${eventId} AND checked_in_by IS NOT NULL
        UNION
        SELECT ds.staff_email FROM door_sales ds JOIN orders o ON o.id = ds.order_id WHERE o.event_id = ${eventId}
      ) s
      LEFT JOIN (
        SELECT checked_in_by AS email, COUNT(*) AS n FROM tickets
        WHERE event_id = ${eventId} AND status = 'checked_in' AND checked_in_by IS NOT NULL GROUP BY checked_in_by
      ) c ON c.email = s.email
      LEFT JOIN (
        SELECT ds.staff_email AS email, COUNT(*) AS orders, SUM(x.tickets) AS tickets, SUM(o.total_cents) AS revenue
        FROM door_sales ds
        JOIN orders o ON o.id = ds.order_id AND o.event_id = ${eventId} AND ${PAID}
        LEFT JOIN LATERAL (
          SELECT COUNT(*) AS tickets FROM tickets t WHERE t.order_id = o.id AND t.status NOT IN ('void','refunded')
        ) x ON TRUE
        GROUP BY ds.staff_email
      ) d ON d.email = s.email
      ORDER BY check_ins DESC, s.email`)
    return {
      door: pick(true),
      online: pick(false),
      staff: staffRows.map((r) => ({
        email: r.email,
        checkIns: Number(r.check_ins),
        doorOrders: Number(r.door_orders),
        doorTickets: Number(r.door_tickets),
        doorRevenueCents: Number(r.door_revenue),
      })),
    }
  } catch (error) {
    console.error(JSON.stringify({ level: 'error', msg: 'door_report_failed', error: error instanceof Error ? error.message.slice(0, 200) : 'unknown' }))
    return { door: empty, online: empty, staff: [] }
  }
}
