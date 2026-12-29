import { NextResponse } from 'next/server'
import { recordEventView } from '@/lib/tickets/event-views'
import { clientIp } from '@/lib/tickets/rate-limit'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

/** Counts a visit to an event page. Always answers ok, so a counting problem never reaches the page. */
export async function POST(req: Request, { params }: { params: Promise<{ slug: string }> }) {
  try {
    const { slug } = await params
    const body = await req.json().catch(() => null) as { source?: unknown; ref?: unknown } | null
    if (body?.source === 'web' || body?.source === 'app') {
      await recordEventView({
        slug,
        source: body.source,
        ref: body.ref,
        ip: clientIp(req.headers.get('x-forwarded-for'), req.headers.get('x-real-ip')),
        userAgent: req.headers.get('user-agent'),
      })
    }
  } catch (error) {
    console.error(JSON.stringify({ level: 'error', msg: 'event_view_failed', error: error instanceof Error ? error.message.slice(0, 200) : 'unknown' }))
  }
  return NextResponse.json({ ok: true }, { headers: { 'Cache-Control': 'no-store' } })
}
