import { NextResponse } from 'next/server'
import { assignedDoorEvents, listDoorEvents } from '@/lib/staff/door'
import { requireStaff } from '@/lib/staff/role'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export async function GET() {
  const guard = await requireStaff(['admin', 'door_staff'])
  if (!guard.ok) return NextResponse.json({ error: guard.error }, { status: guard.status })
  // Door staff get their one assigned event, or nothing until an admin assigns one.
  const events = guard.staff.role === 'admin' ? await listDoorEvents() : await assignedDoorEvents(guard.staff.assignedEventId)
  return NextResponse.json({ events }, { headers: { 'Cache-Control': 'private, no-store' } })
}
