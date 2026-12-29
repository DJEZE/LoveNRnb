import { NextRequest, NextResponse } from 'next/server'
import { createCustomDoorPaymentIntent, createDoorPaymentIntent } from '@/lib/tickets/door-payment'
import { eventDenied, requireStaff } from '@/lib/staff/role'
import { inPersonPaymentsOff } from '@/lib/admin/event-overview'
import { rateLimited } from '@/lib/security/limit'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

/**
 * Admins only; door staff can only scan. Prices on the server with the website's fee logic, then creates a card_present PaymentIntent.
 * Send `custom: { amountCents, note }` instead of `items` to charge an amount staff typed in.
 */
export async function POST(req: NextRequest) {
  const guard = await requireStaff(['admin'])
  if (!guard.ok) return NextResponse.json({ error: guard.error }, { status: guard.status })
  const body = await req.json().catch(() => null) as {
    eventId?: unknown; items?: unknown; custom?: unknown; email?: unknown; phone?: unknown; idempotencyKey?: unknown
  } | null
  const isCustom = body?.custom !== undefined && body.custom !== null
  if (!body || typeof body.eventId !== 'string' || typeof body.idempotencyKey !== 'string' || Array.isArray(body.items) === isCustom) {
    return NextResponse.json({ error: 'Bad request' }, { status: 400 })
  }
  const denied = eventDenied(guard.staff, body.eventId)
  if (denied) return denied
  if (await inPersonPaymentsOff(body.eventId)) {
    return NextResponse.json({ error: 'In-person payments are turned off for this event' }, { status: 403 })
  }
  const sale = {
    eventId: body.eventId,
    email: typeof body.email === 'string' ? body.email : null,
    phone: typeof body.phone === 'string' ? body.phone : null,
    idempotencyKey: body.idempotencyKey,
    staffId: guard.staff.adminUserId ?? '',
    staffEmail: guard.staff.email ?? '',
  }
  if (isCustom) {
    const limited = await rateLimited(req, 'POST /api/terminal/payment-intent custom', 30, 60 * 1000, `staff:${guard.staff.email ?? 'unknown'}`)
    if (limited) return limited
    const custom = await createCustomDoorPaymentIntent({ ...sale, custom: body.custom })
    if (!custom.ok) return NextResponse.json({ error: custom.error }, { status: custom.status })
    return NextResponse.json(custom.value, { headers: { 'Cache-Control': 'no-store' } })
  }
  const items = (body.items as { ticketTypeId?: unknown; quantity?: unknown }[]).map((i) => ({
    ticketTypeId: String(i?.ticketTypeId ?? ''),
    quantity: Number(i?.quantity),
  }))
  const result = await createDoorPaymentIntent({ ...sale, items })
  if (!result.ok) return NextResponse.json({ error: result.error }, { status: result.status })
  return NextResponse.json(result.value, { headers: { 'Cache-Control': 'no-store' } })
}
