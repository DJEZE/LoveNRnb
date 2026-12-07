import { NextRequest, NextResponse } from 'next/server'
import { ConfigError } from '@/lib/tickets/config'
import { brevoSender } from '@/lib/tickets/email'
import { liveTicketPayments, returnStatusResult } from '@/lib/tickets/return-order'
import { currentReturnViewer } from '@/lib/tickets/return-viewer'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export async function GET(req: NextRequest) {
  try {
    const url = new URL(req.url)
    const { viewer } = await currentReturnViewer()
    const result = await returnStatusResult({
      paymentIntentId: url.searchParams.get('payment_intent'),
      clientSecret: url.searchParams.get('payment_intent_client_secret'),
      sessionId: url.searchParams.get('session_id'),
    }, {
      payments: liveTicketPayments(),
      sender: brevoSender,
      viewer,
    })
    return NextResponse.json(result.body, {
      status: result.httpStatus,
      headers: { 'Cache-Control': 'no-store' },
    })
  } catch (error) {
    if (error instanceof ConfigError) {
      return NextResponse.json({ status: 'pending' }, { status: 503, headers: { 'Cache-Control': 'no-store' } })
    }
    console.error(JSON.stringify({
      level: 'error',
      msg: 'ticket_return_status_failed',
      error: error instanceof Error ? error.message : 'status failed',
    }))
    return NextResponse.json({ status: 'processing' }, { status: 200, headers: { 'Cache-Control': 'no-store' } })
  }
}
