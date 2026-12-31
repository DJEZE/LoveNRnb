import { NextRequest, NextResponse } from 'next/server'
import { readClerkUserId } from '@/lib/accounts/session'
import { UTM_COOKIE, decodeUtmCookie } from '@/lib/attribution/utm'
import { requestMatch } from '@/lib/meta/match'
import { ConfigError } from '@/lib/tickets/config'
import { createMultiTicketCheckout } from '@/lib/tickets/checkout-multi'
import { parsePublicCheckout } from '@/lib/tickets/buyer'
import { clientIp } from '@/lib/tickets/rate-limit'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export async function POST(req: NextRequest) {
  try {
    const rateSubject = clientIp(req.headers.get('x-forwarded-for'), req.headers.get('x-real-ip'))
    const idempotencyKey = req.headers.get('idempotency-key') ?? ''
    const body = await req.json().catch(() => null) as {
      items?: { ticketTypeId: string; quantity: number }[]
      firstName?: string
      lastName?: string
      email?: string
      phone?: string | null
      gender?: string | null
      promoCodeId?: string | null
    } | null

    if (!body || !Array.isArray(body.items) || body.items.length === 0) {
      return NextResponse.json({ error: 'Choose at least one ticket.' }, { status: 400 })
    }
    const buyer = parsePublicCheckout(body)
    if (!buyer.ok) return NextResponse.json({ error: buyer.error }, { status: 400 })

    const clerkUserId = await readClerkUserId()
    const result = await createMultiTicketCheckout({
      items: body.items,
      name: buyer.buyer.name,
      email: buyer.buyer.email,
      phone: buyer.buyer.phone,
      firstName: buyer.buyer.firstName,
      lastName: buyer.buyer.lastName,
      gender: buyer.buyer.gender,
      idempotencyKey,
      rateSubject,
      clerkUserId,
      attribution: requestMatch(req, clerkUserId),
      promoCodeId: typeof body.promoCodeId === 'string' ? body.promoCodeId : null,
      utm: decodeUtmCookie(req.cookies.get(UTM_COOKIE)?.value),
    })

    if (!result.ok) {
      const headers = result.retryAt
        ? { 'Retry-After': String(Math.max(1, Math.ceil((result.retryAt.getTime() - Date.now()) / 1000))) }
        : undefined
      return NextResponse.json(
        { error: result.error, remaining: result.remaining },
        { status: result.status, headers },
      )
    }
    return NextResponse.json({ url: result.url })
  } catch (error) {
    if (error instanceof ConfigError) {
      return NextResponse.json({ error: error.message }, { status: 500 })
    }
    console.error(JSON.stringify({
      level: 'error',
      msg: 'ticket_multi_checkout_failed',
      error: error instanceof Error ? error.message : 'Checkout failed',
    }))
    return NextResponse.json({ error: 'Checkout failed' }, { status: 500 })
  }
}
