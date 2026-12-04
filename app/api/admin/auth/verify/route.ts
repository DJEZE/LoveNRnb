import { NextRequest, NextResponse } from 'next/server'
import { verifySession, SESSION_COOKIE } from '@/lib/admin/auth'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

// Internal endpoint called by middleware to validate admin sessions
export async function POST(req: NextRequest) {
  try {
    const token = req.cookies.get(SESSION_COOKIE)?.value ?? ''
    const user = await verifySession(token)
    if (!user) return NextResponse.json({ ok: false }, { status: 401 })
    return NextResponse.json({ ok: true, email: user.email, role: user.role })
  } catch {
    return NextResponse.json({ ok: false }, { status: 401 })
  }
}
