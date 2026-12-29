import { NextResponse } from 'next/server'
import { STAFF_LOOKUP_FAILED, staffForClerkUser } from '@/lib/staff/role'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const noStore = { 'Cache-Control': 'private, no-store' }

/**
 * "admin" | "door_staff" | "fan" for the signed-in app user. "fan" is only sent once we know who they are and that
 * they are not staff. No valid sign-in is a 401, and a Clerk or database failure is a 503: the app keeps the role it had.
 */
export async function GET() {
  try {
    const found = await staffForClerkUser()
    if (!found.signedIn) return NextResponse.json({ error: 'Not logged in' }, { status: 401, headers: noStore })
    return NextResponse.json({ role: found.role }, { headers: noStore })
  } catch {
    return NextResponse.json({ error: STAFF_LOOKUP_FAILED }, { status: 503, headers: noStore })
  }
}
