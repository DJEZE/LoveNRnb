import { NextResponse, type NextRequest } from 'next/server'
import { count, METRICS, type Metric } from '@/lib/fhg/store'
import { rateLimited } from '@/lib/security/limit'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const FROM_BROWSER = METRICS.filter((m) => !['partnership_inquiry', 'contact_submission', 'newsletter_signup'].includes(m))

/** Adds one to a daily count. Stores no cookies, addresses or visitor details. */
export async function POST(req: NextRequest) {
  const limited = await rateLimited(req, 'POST /api/fhg/track', 300, 60 * 60 * 1000)
  if (limited) return limited
  const b = (await req.json().catch(() => null)) as { metric?: string; key?: string } | null
  const metric = FROM_BROWSER.find((m) => m === b?.metric) as Metric | undefined
  if (metric && typeof b?.key === 'string' && /^[\w\-/:.]{1,120}$/.test(b.key)) await count(metric, b.key)
  return new NextResponse(null, { status: 204 })
}
