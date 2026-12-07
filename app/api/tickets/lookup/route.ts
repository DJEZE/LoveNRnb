import { NextRequest, NextResponse } from 'next/server'
import { LOOKUP_MESSAGE } from '@/lib/tickets/access-code'
import { deliverAccessEmail } from '@/lib/tickets/access-mail'
import { siteOrigin } from '@/lib/tickets/config'
import { requestTicketLookup } from '@/lib/tickets/lookup'
import { clientIp } from '@/lib/tickets/rate-limit'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => null) as { email?: unknown; orderNumber?: unknown } | null
  const email = typeof body?.email === 'string' ? body.email : ''
  const orderNumber = typeof body?.orderNumber === 'string' ? body.orderNumber : null
  try {
    const result = await requestTicketLookup({
      email,
      orderNumber,
      ip: clientIp(req.headers.get('x-forwarded-for'), req.headers.get('x-real-ip')),
      origin: siteOrigin(),
      send: deliverAccessEmail,
    })
    return NextResponse.json({ message: result.message })
  } catch (error) {
    console.error(JSON.stringify({
      level: 'error',
      msg: 'ticket_lookup_failed',
      error: error instanceof Error ? error.message : 'lookup failed',
    }))
    return NextResponse.json({ message: LOOKUP_MESSAGE })
  }
}
