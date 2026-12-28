import { NextResponse } from 'next/server'
import { listStaffDoorOrders } from '@/lib/staff/door-orders'
import { eventDenied, requireStaff } from '@/lib/staff/role'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

/** Orders tab in Door mode: every paid order for the event, with each ticket's scan status. */
export async function GET(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  const guard = await requireStaff(['admin', 'door_staff'])
  if (!guard.ok) return NextResponse.json({ error: guard.error }, { status: guard.status })
  const { id } = await ctx.params
  const denied = eventDenied(guard.staff, id)
  if (denied) return denied
  return NextResponse.json(await listStaffDoorOrders(id), { headers: { 'Cache-Control': 'private, no-store' } })
}
