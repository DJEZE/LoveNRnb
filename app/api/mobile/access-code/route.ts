import { NextRequest, NextResponse } from 'next/server'
import { decorateTier } from '@/lib/mobile-sheet'
import { ConfigError } from '@/lib/tickets/config'
import { unlockAccessTiers } from '@/lib/tickets/catalog'
import { clientIp, consumeRateLimit } from '@/lib/tickets/rate-limit'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

/** Same unlock logic and rate limit as /api/tickets/access-code, with the tiers shaped for the app. */
export async function POST(req: NextRequest) {
  try {
    const rate = await consumeRateLimit({
      route: 'POST /api/mobile/access-code',
      subject: clientIp(req.headers.get('x-forwarded-for'), req.headers.get('x-real-ip')),
    })
    if (!rate.allowed) {
      return NextResponse.json(
        { error: 'Too many tries. Wait a few minutes.' },
        {
          status: 429,
          headers: { 'Retry-After': String(Math.max(1, Math.ceil((rate.retryAt.getTime() - Date.now()) / 1000))) },
        },
      )
    }
    const body = await req.json().catch(() => null) as { slug?: unknown; code?: unknown } | null
    const slug = typeof body?.slug === 'string' ? body.slug.trim() : ''
    const code = typeof body?.code === 'string' ? body.code : ''
    if (!slug || slug.length > 120 || !code.trim() || code.length > 64) {
      return NextResponse.json({ tiers: [] })
    }
    const tiers = await unlockAccessTiers(slug, code)
    return NextResponse.json({ tiers: tiers.map(decorateTier) })
  } catch (error) {
    if (error instanceof ConfigError) {
      return NextResponse.json({ error: error.message }, { status: 500 })
    }
    console.error(JSON.stringify({
      level: 'error',
      msg: 'mobile_access_code_failed',
      error: error instanceof Error ? error.message : 'unlock failed',
    }))
    return NextResponse.json({ error: 'Could not check that code.' }, { status: 500 })
  }
}
