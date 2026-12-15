import { NextResponse } from 'next/server'
import { staffForClerkUser } from '@/lib/staff/role'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

/** "admin" | "door_staff" | "fan" for the signed-in app user. Signed out reads as fan. */
export async function GET() {
  try {
    const found = await staffForClerkUser()
    return NextResponse.json({ role: found.role }, { headers: { 'Cache-Control': 'private, no-store' } })
  } catch {
    return NextResponse.json({ role: 'fan' }, { headers: { 'Cache-Control': 'private, no-store' } })
  }
}
