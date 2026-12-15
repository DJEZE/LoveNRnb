import { NextResponse } from 'next/server'
import { listDoorEvents } from '@/lib/staff/door'
import { requireStaff } from '@/lib/staff/role'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export async function GET() {
  const guard = await requireStaff(['admin', 'door_staff'])
  if (!guard.ok) return NextResponse.json({ error: guard.error }, { status: guard.status })
  return NextResponse.json({ events: await listDoorEvents() }, { headers: { 'Cache-Control': 'private, no-store' } })
}
