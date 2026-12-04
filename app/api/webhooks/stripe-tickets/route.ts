import { NextRequest, NextResponse } from 'next/server'
import { ConfigError } from '@/lib/tickets/config'
import { constructTicketEvent } from '@/lib/tickets/payments'
import { toTicketEvent } from '@/lib/tickets/stripe-events'
import { acknowledgeWebhook, processTicketWebhook } from '@/lib/tickets/webhook'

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
