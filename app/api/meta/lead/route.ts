import { NextRequest, NextResponse } from 'next/server'
import { sendCapiLead } from '@/lib/meta/capi'
import { isLeadEventId, isMetaExcludedPath, sanitizeClientIp, sanitizeMetaClickId, sanitizeUserAgent } from '@/lib/meta/events'
import { rateLimited } from '@/lib/security/limit'
import { clientIp } from '@/lib/tickets/rate-limit'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const CONTENT_NAMES = new Set(['laylo'])

/** Server half of the Laylo-click Lead. The browser sends the same event id, so Meta counts it once. */
export async function POST(req: NextRequest) {
  const limited = await rateLimited(req, 'POST /api/meta/lead', 60, 60 * 1000)
  if (limited) return limited
  const body = await req.json().catch(() => null) as { eventId?: unknown; contentName?: unknown; path?: unknown } | null
  const path = typeof body?.path === 'string' ? body.path.split(/[?#]/)[0] : ''
  if (
    !body || !isLeadEventId(body.eventId) || typeof body.contentName !== 'string' || !CONTENT_NAMES.has(body.contentName)
    || !path.startsWith('/') || path.length > 200 || isMetaExcludedPath(path)
  ) {
    return new NextResponse(null, { status: 204 })
  }
  const ip = clientIp(req.headers.get('x-forwarded-for'), req.headers.get('x-real-ip'))
  await sendCapiLead({
    eventId: body.eventId,
    contentName: body.contentName,
    path,
    user: {
      fbp: sanitizeMetaClickId(req.cookies.get('_fbp')?.value),
      fbc: sanitizeMetaClickId(req.cookies.get('_fbc')?.value),
      clientIpAddress: sanitizeClientIp(ip),
      clientUserAgent: sanitizeUserAgent(req.headers.get('user-agent')),
    },
  })
  return new NextResponse(null, { status: 204 })
}
