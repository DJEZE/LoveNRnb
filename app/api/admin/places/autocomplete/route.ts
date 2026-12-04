import { NextRequest, NextResponse } from 'next/server'
import { verifySession, SESSION_COOKIE } from '@/lib/admin/auth'
import { placesClientFromEnv, suggestPlaces } from '@/lib/places'
import { clientIp, consumeRateLimit } from '@/lib/tickets/rate-limit'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export async function POST(req: NextRequest) {
  const token = req.cookies.get(SESSION_COOKIE)?.value ?? ''
  if (!await verifySession(token)) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const rate = await consumeRateLimit({
    route: 'POST /api/admin/places/autocomplete',
    subject: clientIp(req.headers.get('x-forwarded-for'), req.headers.get('x-real-ip')),
    limit: 30,
    windowMs: 60_000,
  })
  if (!rate.allowed) return NextResponse.json({ enabled: false, suggestions: [] }, { status: 429 })

  const body = await req.json().catch(() => null) as { query?: string; sessionToken?: string } | null
  const result = await suggestPlaces(body?.query ?? '', body?.sessionToken ?? '', placesClientFromEnv())
  return NextResponse.json(result)
}
