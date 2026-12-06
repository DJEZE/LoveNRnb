import { NextRequest, NextResponse } from 'next/server'
import { getPrisma } from '@/lib/tickets/db'
import { verifyPassword, createSession, sessionCookieValue } from '@/lib/customer/auth'

export const runtime = 'nodejs'

export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => null) as { email?: string; password?: string } | null
  if (!body) return NextResponse.json({ error: 'Bad request' }, { status: 400 })

  const email = (body.email ?? '').trim().toLowerCase()
  const password = body.password ?? ''
  if (!email || !password) return NextResponse.json({ error: 'Email and password are required' }, { status: 400 })

  const customer = await getPrisma().customer.findUnique({ where: { email } })
  if (!customer || !customer.passwordHash) {
    return NextResponse.json({ error: 'Invalid email or password' }, { status: 401 })
  }

  const ok = await verifyPassword(password, customer.passwordHash)
  if (!ok) return NextResponse.json({ error: 'Invalid email or password' }, { status: 401 })

  const sessionToken = await createSession(customer.id)
  const res = NextResponse.json({
    ok: true,
    customer: { id: customer.id, name: customer.name, email: customer.email, emailVerified: customer.emailVerified },
  })
  res.headers.set('Set-Cookie', sessionCookieValue(sessionToken))
  return res
}
