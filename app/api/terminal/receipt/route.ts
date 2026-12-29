import { NextRequest, NextResponse } from 'next/server'
import { sendDoorReceipt } from '@/lib/tickets/door-receipt'
import { canWorkEvent, requireStaff } from '@/lib/staff/role'
import { rateLimited } from '@/lib/security/limit'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

/** Admins only; door staff can only scan. Emails a private digital receipt (approved or declined) for a door payment. */
export async function POST(req: NextRequest) {
  const guard = await requireStaff(['admin'])
  if (!guard.ok) return NextResponse.json({ error: guard.error }, { status: guard.status })
  const limited = await rateLimited(req, 'POST /api/terminal/receipt', 30, 60 * 1000, `staff:${guard.staff.email ?? 'unknown'}`)
  if (limited) return limited
  const body = await req.json().catch(() => null) as { paymentIntentId?: unknown; email?: unknown; status?: unknown; eventName?: unknown } | null
  if (!body) return NextResponse.json({ error: 'Bad request' }, { status: 400 })
  // eventName from the app is ignored on purpose: the name comes from our own database.
  const result = await sendDoorReceipt({
    paymentIntentId: body.paymentIntentId,
    email: body.email,
    status: body.status,
    staffEmail: guard.staff.email,
    isAdmin: guard.staff.role === 'admin',
    canUseEvent: (eventId) => canWorkEvent(guard.staff, eventId),
  })
  if (!result.ok) return NextResponse.json({ error: result.error }, { status: result.status })
  return NextResponse.json({ ok: true })
}
