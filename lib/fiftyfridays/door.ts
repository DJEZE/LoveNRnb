import { reconcileSession } from './confirm'
import { typeWindowGate } from '@/lib/tickets/entry-gate'
import { markCheckedIn } from '@/lib/tickets/entry'
import { getPrisma } from '@/lib/tickets/db'
import { Prisma } from '@prisma/client'
import { sessionByDate, type Session } from './store'
import { localDate } from './time'

/** Tonight's Friday (until 6 AM Saturday), or null on any other night or when it is canceled. */
export async function doorSession(now = new Date()): Promise<Session | null> {
  const s = await sessionByDate(localDate(new Date(now.getTime() - 6 * 3_600_000)))
  return s && s.status !== 'canceled' ? s : null
}

/** Check-in from the door list. Lets in the next unused ticket of that booking, under the same cutoff as a scan. */
export async function checkInBooking(session: Session, bookingId: string, by: string, now = new Date()): Promise<string> {
  const [b] = await getPrisma().$queryRaw<{ order_id: string | null; name: string }[]>(Prisma.sql`SELECT order_id, name FROM experience_bookings WHERE id = ${bookingId} AND session_id = ${session.id}`)
  if (!b?.order_id) throw new Error('That booking has no ticket yet.')
  const ticket = await getPrisma().ticket.findFirst({ where: { orderId: b.order_id, eventId: session.eventId, status: 'issued' }, orderBy: { id: 'asc' } })
  if (!ticket) throw new Error(`${b.name} is already checked in, or the ticket is no longer valid.`)
  const gate = await typeWindowGate({ ticketId: ticket.id, scannedBy: by, isAdmin: false, now })
  if (!gate.ok) throw new Error(gate.message)
  if (!await markCheckedIn({ ticketId: ticket.id, tokenVersion: ticket.tokenVersion, checkedInBy: by })) throw new Error('Already checked in.')
  await reconcileSession(session.id, now)
  return `${b.name} is in.`
}
