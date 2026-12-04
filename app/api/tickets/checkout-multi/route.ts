import { NextRequest, NextResponse } from 'next/server'
import { ConfigError } from '@/lib/tickets/config'
import { createMultiTicketCheckout } from '@/lib/tickets/checkout-multi'
import { clientIp } from '@/lib/tickets/rate-limit'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export async function POST(req: NextRequest) {
  try {
    const rateSubject = clientIp(req.headers.get('x-forwarded-for'), req.headers.get('x-real-ip'))
    const idempotencyKey = req.headers.get('idempotency-key') ?? ''
    const body = await req.json().catch(() => null) as {
      items?: { ticketTypeId: string; quantity: number }[]
      name?: string
      email?: string
      phone?: string | null
    } | null

    if (!body || !Array.isArray(body.items) || body.items.length === 0) {
      return NextResponse.json({ error: 'Choose at least one ticket.' }, { status: 400 })
    }

    const result = await createMultiTicketCheckout({
      items: body.items,
      name: typeof body.name === 'string' ? body.name : '',
      email: typeof body.email === 'string' ? body.email : '',
      phone: typeof body.phone === 'string' ? body.phone : null,
      idempotencyKey,
      rateSubject,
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
