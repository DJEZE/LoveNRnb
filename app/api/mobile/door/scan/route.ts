import { NextRequest, NextResponse } from 'next/server'
import { doorScan } from '@/lib/staff/door'
import { requireStaff } from '@/lib/staff/role'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export async function POST(req: NextRequest) {
  const guard = await requireStaff(['admin', 'door_staff'])
  if (!guard.ok) return NextResponse.json({ error: guard.error }, { status: guard.status })
  const body = await req.json().catch(() => null) as { token?: unknown; eventId?: unknown; override?: unknown; reason?: unknown } | null
  if (typeof body?.token !== 'string' || !body.token || typeof body.eventId !== 'string' || !body.eventId) {
    return NextResponse.json({ error: 'Missing token or event' }, { status: 400 })
  }
  const result = await doorScan({
    token: body.token.trim(),
    eventId: body.eventId,
    staffEmail: guard.staff.email,
    canOverride: guard.staff.role === 'admin',
    override: body.override === true,
    reason: typeof body.reason === 'string' ? body.reason : undefined,
  })
  return NextResponse.json(result)
}
