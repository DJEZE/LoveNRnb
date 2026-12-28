import { NextRequest, NextResponse } from 'next/server'
import { syncOfflineScans } from '@/lib/staff/door'
import { eventDenied, requireStaff } from '@/lib/staff/role'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

/** Check-ins that were scanned with no signal, sent when the phone is back online. */
export async function POST(req: NextRequest) {
  const guard = await requireStaff(['admin', 'door_staff'])
  if (!guard.ok) return NextResponse.json({ error: guard.error }, { status: guard.status })
  const body = await req.json().catch(() => null) as { eventId?: unknown; scans?: unknown } | null
  if (typeof body?.eventId !== 'string' || !Array.isArray(body.scans)) {
    return NextResponse.json({ error: 'Bad request' }, { status: 400 })
  }
  const denied = eventDenied(guard.staff, body.eventId)
  if (denied) return denied
  const scans = body.scans
    .filter((s): s is { ticketId: string; scannedAt?: string } => typeof s?.ticketId === 'string')
    .map((s) => ({ ticketId: s.ticketId, scannedAt: typeof s.scannedAt === 'string' ? s.scannedAt : undefined }))
  const results = await syncOfflineScans({ eventId: body.eventId, staffEmail: guard.staff.email, scans })
  return NextResponse.json({ results })
}
