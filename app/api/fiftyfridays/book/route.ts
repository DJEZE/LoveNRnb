import { NextResponse, type NextRequest } from 'next/server'
import { readClerkUserId } from '@/lib/accounts/session'
import { decodeUtmCookie, UTM_COOKIE } from '@/lib/attribution/utm'
import { book, type BookingRequest } from '@/lib/fiftyfridays/booking'
import { requestMatch } from '@/lib/meta/match'
import { freeOrderClientSecret } from '@/lib/tickets/return-access'
import { clientIp } from '@/lib/tickets/rate-limit'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const KINDS = ['ladies_rsvp', 'admission', 'section', 'celebration']

export async function POST(req: NextRequest) {
  const body = (await req.json().catch(() => null)) as (BookingRequest & { fbp?: unknown; fbc?: unknown }) | null
  if (!body || typeof body !== 'object' || !KINDS.includes(body.kind) || typeof body.date !== 'string') return NextResponse.json({ error: 'Bad request' }, { status: 400 })
  try {
    const ip = clientIp(req.headers.get('x-forwarded-for'), req.headers.get('x-real-ip'))
    const clerkUserId = await readClerkUserId()
    const match = requestMatch(req, clerkUserId, body)
    const r = await book(body, {
      rateSubject: ip, clerkUserId, utm: decodeUtmCookie(req.cookies.get(UTM_COOKIE)?.value),
      attribution: match,
    })
    if (!r.ok) return NextResponse.json({ error: r.error }, { status: r.status })
    if (r.state === 'confirmed') return NextResponse.json({ state: r.state, paymentIntentId: r.paymentIntentId, clientSecret: freeOrderClientSecret(r.paymentIntentId) })
    return NextResponse.json(r.state === 'pay' ? { ...r, externalId: match.externalId } : r)
  } catch (error) {
    console.error(JSON.stringify({ level: 'error', msg: 'fifty_fridays_booking_failed', error: error instanceof Error ? error.message.slice(0, 300) : 'unknown' }))
    return NextResponse.json({ error: 'That did not go through. Nothing was charged. Try again.' }, { status: 500 })
  }
}
