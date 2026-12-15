import { NextResponse } from 'next/server'
import { siteOrigin } from '@/lib/tickets/config'
import { createHandoffToken } from '@/lib/staff/handoff'
import { requireStaff } from '@/lib/staff/role'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

/** Admins only. Returns a one-time URL (60 seconds) that signs the in-app browser into /admin. */
export async function POST() {
  try {
    const guard = await requireStaff(['admin'])
    if (!guard.ok) return NextResponse.json({ error: guard.error }, { status: guard.status })
    if (!guard.staff.adminUserId) return NextResponse.json({ error: 'Staff only' }, { status: 403 })
    const token = await createHandoffToken(guard.staff.adminUserId)
    const url = `${siteOrigin()}/api/mobile/admin-handoff/consume?token=${encodeURIComponent(token)}`
    return NextResponse.json({ url, expiresInSeconds: 60 }, { headers: { 'Cache-Control': 'no-store' } })
  } catch (error) {
    console.error('[admin-handoff]', error instanceof Error ? error.message : error)
    return NextResponse.json({ error: 'Could not open the admin portal.' }, { status: 500 })
  }
}
