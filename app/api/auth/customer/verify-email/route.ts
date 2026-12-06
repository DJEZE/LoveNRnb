import { NextRequest, NextResponse } from 'next/server'
import { consumeVerifyToken, createVerifyToken, getTokenFromCookie, getSessionCustomer } from '@/lib/customer/auth'
import { sendVerifyEmail } from '@/lib/customer/email'
import { getPrisma } from '@/lib/tickets/db'

export const runtime = 'nodejs'

export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => null) as { token?: string; resend?: boolean } | null
  if (!body) return NextResponse.json({ error: 'Bad request' }, { status: 400 })

  if (body.resend) {
    const sessionToken = getTokenFromCookie(req.headers.get('cookie'))
    const customer = await getSessionCustomer(sessionToken)
    if (!customer) return NextResponse.json({ error: 'Not logged in' }, { status: 401 })
    if (customer.emailVerified) return NextResponse.json({ ok: true })
    const verifyToken = await createVerifyToken(customer.id)
    const origin = req.headers.get('origin') ?? process.env.NEXT_PUBLIC_SITE_URL ?? 'https://lovenrnb.com'
    void sendVerifyEmail(customer.email, customer.name, `${origin}/account/verify-email?token=${verifyToken}`)
    return NextResponse.json({ ok: true })
  }

  const token = body.token ?? ''
  if (!token) return NextResponse.json({ error: 'Token is required' }, { status: 400 })
  const customerId = await consumeVerifyToken(token)
  if (!customerId) return NextResponse.json({ error: 'Invalid or expired verification link' }, { status: 400 })
  const customer = await getPrisma().customer.findUnique({ where: { id: customerId } })
  return NextResponse.json({ ok: true, customer: { id: customerId, name: customer?.name, email: customer?.email } })
}
