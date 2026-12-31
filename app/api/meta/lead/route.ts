import { NextRequest, NextResponse } from 'next/server'
import { readClerkUserId } from '@/lib/accounts/session'
import { sendCapiLead } from '@/lib/meta/capi'
import { isLeadEventId, isMetaExcludedPath, sanitizeClientIp, sanitizeUserAgent } from '@/lib/meta/events'
import { requestMatch } from '@/lib/meta/match'
import { isHashedId } from '@/lib/meta/visitor'
import { rateLimited } from '@/lib/security/limit'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const CONTENT_NAMES = new Set(['laylo'])

/** Server half of the Laylo-click Lead. The browser sends the same event id, so Meta counts it once. */
export async function POST(req: NextRequest) {
  const limited = await rateLimited(req, 'POST /api/meta/lead', 60, 60 * 1000)
  if (limited) return limited
  const body = await req.json().catch(() => null) as { eventId?: unknown; contentName?: unknown; path?: unknown; externalId?: unknown } | null
  const path = typeof body?.path === 'string' ? body.path.split(/[?#]/)[0] : ''
  if (
    !body || !isLeadEventId(body.eventId) || typeof body.contentName !== 'string' || !CONTENT_NAMES.has(body.contentName)
    || !path.startsWith('/') || path.length > 200 || isMetaExcludedPath(path)
  ) {
    return new NextResponse(null, { status: 204 })
  }
  // The value the pixel used wins, so the browser and server Lead carry the same external_id.
  const sentId = isHashedId(body.externalId) ? body.externalId : null
  const match = requestMatch(req, sentId ? null : await readClerkUserId())
  await sendCapiLead({
    eventId: body.eventId,
    contentName: body.contentName,
    path,
    user: {
      fbp: match.fbp,
      fbc: match.fbc,
      clientIpAddress: sanitizeClientIp(match.clientIp),
      clientUserAgent: sanitizeUserAgent(match.clientUserAgent),
      externalId: sentId ?? match.externalId,
    },
  })
  return new NextResponse(null, { status: 204 })
}
