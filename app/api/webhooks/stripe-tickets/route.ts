import { NextRequest, NextResponse } from 'next/server'
import { ConfigError, requireEnv, ticketKeyIsLive } from '@/lib/tickets/config'
import { constructTicketEvent } from '@/lib/tickets/payments'
import { toTicketEvent } from '@/lib/tickets/stripe-events'
import { acknowledgeWebhook, processTicketWebhook } from '@/lib/tickets/webhook'

const LIVEMODE_MISMATCH =
  'Stripe event livemode does not match the ticket Stripe key. A test event cannot issue tickets against a live key, and a live event cannot issue tickets against a test key.'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export async function POST(req: NextRequest) {
  const signature = req.headers.get('stripe-signature')
  if (!signature) {
    return NextResponse.json({ error: 'Missing stripe-signature' }, { status: 400 })
  }
  const payload = await req.text()
  let event
  try {
    event = constructTicketEvent(payload, signature)
  } catch (error) {
    if (error instanceof ConfigError) {
      return NextResponse.json({ error: error.message }, { status: 500 })
    }
    return NextResponse.json({ error: 'Invalid signature' }, { status: 400 })
  }

  if (event.livemode !== ticketKeyIsLive(requireEnv('STRIPE_SECRET_KEY'))) {
    return NextResponse.json({ error: LIVEMODE_MISMATCH }, { status: 400 })
  }

  try {
    const mapped = toTicketEvent(event)
    if (!mapped) {
      await acknowledgeWebhook(event.id, event.type)
    } else {
      await processTicketWebhook(mapped)
    }
    return NextResponse.json({ received: true })
  } catch (error) {
    if (error instanceof ConfigError) {
      return NextResponse.json({ error: error.message }, { status: 500 })
    }
    return NextResponse.json({ error: 'Webhook processing failed' }, { status: 500 })
  }
}
