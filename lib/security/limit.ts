import { NextRequest, NextResponse } from 'next/server'
import { clientIp, consumeRateLimit } from '@/lib/tickets/rate-limit'

/** Postgres-backed limit. Returns a 429 response when the subject is over the limit. */
export async function rateLimited(
  req: NextRequest,
  route: string,
  limit: number,
  windowMs: number,
  subject?: string,
): Promise<NextResponse | null> {
  const rate = await consumeRateLimit({
    route,
    subject: subject ?? clientIp(req.headers.get('x-forwarded-for'), req.headers.get('x-real-ip')),
    limit,
    windowMs,
  })
  if (rate.allowed) return null
  const seconds = Math.max(1, Math.ceil((rate.retryAt.getTime() - Date.now()) / 1000))
  return NextResponse.json(
    { error: 'Too many requests. Try again shortly.' },
    {
      status: 429,
      headers: {
        'Retry-After': String(seconds),
        'Cache-Control': 'no-store',
      },
    },
  )
}
