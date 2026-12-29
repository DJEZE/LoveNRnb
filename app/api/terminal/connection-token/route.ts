import { NextResponse } from 'next/server'
import { terminalConnectionToken } from '@/lib/tickets/door-payment'
import { requireStaff } from '@/lib/staff/role'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

/** Admins only; door staff can only scan. Gives the Stripe Terminal SDK a short-lived token, plus the Terminal location to use. */
export async function POST() {
  const guard = await requireStaff(['admin'])
  if (!guard.ok) return NextResponse.json({ error: guard.error }, { status: guard.status })
  try {
    return NextResponse.json(await terminalConnectionToken(), { headers: { 'Cache-Control': 'no-store' } })
  } catch (error) {
    console.error('[terminal/connection-token]', error instanceof Error ? error.message : error)
    return NextResponse.json({ error: 'Tap to Pay is not set up yet.' }, { status: 503 })
  }
}
