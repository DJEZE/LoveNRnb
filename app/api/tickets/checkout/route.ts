import { NextRequest, NextResponse } from 'next/server'
import { readClerkUserId } from '@/lib/accounts/session'
import { requestMatch } from '@/lib/meta/match'
import { ConfigError } from '@/lib/tickets/config'
import { createTicketCheckout } from '@/lib/tickets/checkout'
import { parsePublicCheckout } from '@/lib/tickets/buyer'
import { clientIp } from '@/lib/tickets/rate-limit'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export async function POST(req: NextRequest) {
  try {
    const rateSubject = clientIp(req.headers.get('x-forwarded-for'), req.headers.get('x-real-ip'))
    const idempotencyKey = req.headers.get('idempotency-key') ?? ''
    const body = await req.json().catch(() => null) as {
      ticketTypeId?: string
      quantity?: number
      firstName?: string
      lastName?: string
      email?: string
      phone?: string | null
      gender?: string | null
    } | null
    if (!body || typeof body.ticketTypeId !== 'string') {
      return NextResponse.json({ error: 'Choose a ticket.' }, { status: 400 })
    }
    const buyer = parsePublicCheckout(body ?? {})
    if (!buyer.ok) return NextResponse.json({ error: buyer.error }, { status: 400 })
    const clerkUserId = await readClerkUserId()
    const result = await createTicketCheckout({
      ticketTypeId: body.ticketTypeId,
      quantity: Number(body.quantity),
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
      msg: 'ticket_checkout_failed',
      error: error instanceof Error ? error.message : 'Checkout failed',
    }))
    return NextResponse.json({ error: 'Checkout failed' }, { status: 500 })
  }
}
