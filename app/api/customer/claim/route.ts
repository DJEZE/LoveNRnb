import { NextRequest, NextResponse } from 'next/server'
import { linkVerifiedOrders, upsertClerkUser } from '@/lib/accounts/sync'
import { readClerkProfile } from '@/lib/accounts/session'
import { emailsMatch, LOOKUP_MESSAGE, normalizeEmail } from '@/lib/tickets/access-code'
import { deliverAccessEmail } from '@/lib/tickets/access-mail'
import { siteOrigin } from '@/lib/tickets/config'
import { requestTicketLookup } from '@/lib/tickets/lookup'
import { clientIp } from '@/lib/tickets/rate-limit'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export async function POST(req: NextRequest) {
  const profile = await readClerkProfile()
  if (!profile) return NextResponse.json({ error: 'Not logged in' }, { status: 401 })
  const body = await req.json().catch(() => null) as { email?: unknown; orderNumber?: unknown; code?: unknown } | null
  const email = typeof body?.email === 'string' ? body.email : ''
  void body?.orderNumber
  void body?.code
  try {
    const normalized = normalizeEmail(email)
    if (profile.primaryEmailVerified && profile.primaryEmail && normalized && emailsMatch(profile.primaryEmail, normalized)) {
      const customerId = await upsertClerkUser(profile)
      await linkVerifiedOrders(customerId, profile.clerkUserId, profile.primaryEmail)
    }
    const result = await requestTicketLookup({
      email,
      orderNumber: typeof body?.orderNumber === 'string' ? body.orderNumber : null,
      ip: clientIp(req.headers.get('x-forwarded-for'), req.headers.get('x-real-ip')),
      origin: siteOrigin(),
      send: deliverAccessEmail,
    })
    return NextResponse.json({ message: result.message })
  } catch (error) {
    console.error(JSON.stringify({
      level: 'error',
      msg: 'order_claim_failed',
      error: error instanceof Error ? error.message : 'claim failed',
    }))
    return NextResponse.json({ message: LOOKUP_MESSAGE })
  }
}
