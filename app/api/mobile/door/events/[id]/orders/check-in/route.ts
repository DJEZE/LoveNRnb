import { NextResponse } from 'next/server'
import { checkInFromOrder } from '@/lib/staff/door-orders'
import { eventDenied, requireStaff } from '@/lib/staff/role'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

/** Checks a guest in by name: one ticket ({ ticketId }) or everything left on an order ({ orderId }). */
export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const guard = await requireStaff(['admin', 'door_staff'])
  if (!guard.ok) return NextResponse.json({ error: guard.error }, { status: guard.status })
  const { id } = await ctx.params
  const denied = eventDenied(guard.staff, id)
  if (denied) return denied
  const body = await req.json().catch(() => null) as { ticketId?: unknown; orderId?: unknown } | null
  const ticketId = typeof body?.ticketId === 'string' && body.ticketId ? body.ticketId : undefined
  const orderId = typeof body?.orderId === 'string' && body.orderId ? body.orderId : undefined
  if (!ticketId && !orderId) return NextResponse.json({ error: 'Choose a ticket or an order.' }, { status: 400 })
  const result = await checkInFromOrder({ eventId: id, ticketId, orderId, staffEmail: guard.staff.email })
  if (!result.ok) return NextResponse.json({ error: result.error }, { status: result.status })
  return NextResponse.json({ order: result.order, checkedIn: result.checkedIn, message: result.message }, { headers: { 'Cache-Control': 'no-store' } })
}
