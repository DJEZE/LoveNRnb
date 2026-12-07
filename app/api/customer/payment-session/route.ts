import { NextResponse } from 'next/server'
import { readClerkProfile } from '@/lib/accounts/session'
import { getPrisma } from '@/lib/tickets/db'
import { getTicketStripe } from '@/lib/tickets/payments'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export async function GET() {
  const empty = { customerSessionClientSecret: null as string | null, hasSavedCustomer: false }
  const profile = await readClerkProfile()
  if (!profile) return NextResponse.json(empty)
  try {
    const account = await getPrisma().customer.findUnique({
      where: { clerkUserId: profile.clerkUserId },
      select: { stripeCustomerId: true, deletedAt: true },
    })
    if (!account || account.deletedAt || !account.stripeCustomerId) return NextResponse.json(empty)
    const session = await getTicketStripe().customerSessions.create({
      customer: account.stripeCustomerId,
      components: {
        payment_element: {
          enabled: true,
          features: {
            payment_method_allow_redisplay_filters: ['always'],
            payment_method_redisplay: 'enabled',
            payment_method_redisplay_limit: 3,
            payment_method_remove: 'enabled',
            payment_method_save: 'enabled',
            payment_method_save_usage: 'off_session',
          },
        },
      },
    })
    return NextResponse.json({
      customerSessionClientSecret: session.client_secret,
      hasSavedCustomer: true,
    })
  } catch (error) {
    console.error(JSON.stringify({
      level: 'error',
      msg: 'customer_payment_session_unavailable',
      error: error instanceof Error ? error.message : 'Customer session was not created',
    }))
    return NextResponse.json(empty)
  }
}
