import { NextResponse } from 'next/server'
import { doorTicketCache } from '@/lib/staff/door'
import { eventDenied, requireStaff } from '@/lib/staff/role'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

/** The event's valid tickets, for offline scanning on the phone. */
export async function GET(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  const guard = await requireStaff(['admin', 'door_staff'])
  if (!guard.ok) return NextResponse.json({ error: guard.error }, { status: guard.status })
  const { id } = await ctx.params
  const denied = eventDenied(guard.staff, id)
  if (denied) return denied
  return NextResponse.json(await doorTicketCache(id), { headers: { 'Cache-Control': 'private, no-store' } })
}
