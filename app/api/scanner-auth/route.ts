import { NextRequest, NextResponse } from 'next/server'
import { verifyScannerToken, SCANNER_COOKIE } from '@/lib/admin/auth'
import { rateLimited } from '@/lib/security/limit'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

// POST /api/scanner-auth  { token: "..." }
// Sets the scanner_token cookie and redirects to /scan
export async function POST(req: NextRequest) {
  const limited = await rateLimited(req, 'POST /api/scanner-auth', 20, 15 * 60 * 1000)
  if (limited) return limited
  const body = await req.json().catch(() => ({})) as { token?: string }
  const token = body.token?.trim() ?? ''
  const valid = await verifyScannerToken(token)
  if (!valid) {
    return NextResponse.json({ error: 'Invalid scanner token' }, { status: 401 })
  }
  const res = NextResponse.json({ ok: true })
  res.cookies.set({
    name: SCANNER_COOKIE,
    value: token,
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'strict',
    path: '/',
    maxAge: 60 * 60 * 24 * 7, // 7 days
  })
  return res
}
