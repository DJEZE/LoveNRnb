import { NextRequest, NextResponse } from 'next/server'
import { verifySession, SESSION_COOKIE } from '@/lib/admin/auth'
import { signingKeyHealth } from '@/lib/tickets/qr'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export async function GET(req: NextRequest) {
  const token = req.cookies.get(SESSION_COOKIE)?.value ?? ''
  if (!await verifySession(token)) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }
  const report = signingKeyHealth()
  if (report.error) {
    console.error(JSON.stringify({
      level: 'error',
      msg: 'ticket_signing_key_health',
      publicKeys: report.publicKeys,
      signingKey: report.signingKey,
      kid: report.kid,
      matches: report.matches,
      error: report.error,
    }))
  }
  return NextResponse.json(report)
}
