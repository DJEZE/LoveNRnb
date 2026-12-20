import { NextRequest, NextResponse } from 'next/server'
import { readClerkUserId } from '@/lib/accounts/session'
import { ConfigError } from '@/lib/tickets/config'
import { completeFreePromoOrder } from '@/lib/tickets/free-order'
import { freeOrderClientSecret } from '@/lib/tickets/return-access'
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
      fbp?: string | null
      fbc?: string | null
    } | null

    if (!body || !Array.isArray(body.items) || body.items.length === 0) {
      return NextResponse.json({ error: 'Choose at least one ticket.' }, { status: 400 })
    }

    const result = await completeFreePromoOrder({
      items: body.items,
      firstName: body.firstName,
      lastName: body.lastName,
      email: body.email,
      phone: body.phone,
      gender: body.gender,
      promoCodeId: body.promoCodeId,
      idempotencyKey,
      rateSubject,
      clerkUserId: await readClerkUserId(),
      attribution: {
        fbp: typeof body.fbp === 'string' ? body.fbp : null,
        fbc: typeof body.fbc === 'string' ? body.fbc : null,
        clientIp: rateSubject,
        clientUserAgent: req.headers.get('user-agent'),
      },
    })

    if (!result.ok) {
      const headers = result.retryAt
        ? { 'Retry-After': String(Math.max(1, Math.ceil((result.retryAt.getTime() - Date.now()) / 1000))) }
        : undefined
      return NextResponse.json({ error: result.error }, { status: result.status, headers })
    }
    return NextResponse.json({
      orderId: result.orderId,
      paymentIntentId: result.paymentIntentId,
      clientSecret: freeOrderClientSecret(result.paymentIntentId),
      amountCents: result.amountCents,
    })
  } catch (error) {
    if (error instanceof ConfigError) {
      return NextResponse.json({ error: error.message }, { status: 500 })
    }
    console.error(JSON.stringify({
      level: 'error',
      msg: 'ticket_free_order_failed',
      error: error instanceof Error ? error.message : 'Checkout failed',
    }))
    return NextResponse.json({ error: 'Checkout failed' }, { status: 500 })
  }
}
