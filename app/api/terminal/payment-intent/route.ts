import { NextRequest, NextResponse } from 'next/server'
import { createDoorPaymentIntent } from '@/lib/tickets/door-payment'
import { requireStaff } from '@/lib/staff/role'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

/** Staff only. Prices on the server with the website's fee logic, then creates a card_present PaymentIntent. */
export async function POST(req: NextRequest) {
  const guard = await requireStaff(['admin', 'door_staff'])
  if (!guard.ok) return NextResponse.json({ error: guard.error }, { status: guard.status })
  const body = await req.json().catch(() => null) as {
    eventId?: unknown; items?: unknown; email?: unknown; phone?: unknown; idempotencyKey?: unknown
  } | null
  if (!body || typeof body.eventId !== 'string' || !Array.isArray(body.items) || typeof body.idempotencyKey !== 'string') {
    return NextResponse.json({ error: 'Bad request' }, { status: 400 })
  }
  const items = body.items.map((i: { ticketTypeId?: unknown; quantity?: unknown }) => ({
    ticketTypeId: String(i?.ticketTypeId ?? ''),
    quantity: Number(i?.quantity),
  }))
  const result = await createDoorPaymentIntent({
    eventId: body.eventId,
    items,
    email: typeof body.email === 'string' ? body.email : null,
    phone: typeof body.phone === 'string' ? body.phone : null,
    idempotencyKey: body.idempotencyKey,
    staffId: guard.staff.adminUserId ?? '',
    staffEmail: guard.staff.email ?? '',
  })
  if (!result.ok) return NextResponse.json({ error: result.error }, { status: result.status })
  return NextResponse.json(result.value, { headers: { 'Cache-Control': 'no-store' } })
}
