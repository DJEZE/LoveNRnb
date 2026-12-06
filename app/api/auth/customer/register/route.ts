import { NextRequest, NextResponse } from 'next/server'
import { randomBytes } from 'crypto'
import { getPrisma } from '@/lib/tickets/db'
import { hashPassword, createSession, createVerifyToken, sessionCookieValue } from '@/lib/customer/auth'
import { sendVerifyEmail } from '@/lib/customer/email'

export const runtime = 'nodejs'

export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => null) as { name?: string; email?: string; password?: string } | null
  if (!body) return NextResponse.json({ error: 'Bad request' }, { status: 400 })

  const name = (body.name ?? '').trim()
  const email = (body.email ?? '').trim().toLowerCase()
  const password = body.password ?? ''

  if (!name || !email || !password) return NextResponse.json({ error: 'All fields are required' }, { status: 400 })
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return NextResponse.json({ error: 'Invalid email' }, { status: 400 })
  if (password.length < 8) return NextResponse.json({ error: 'Password must be at least 8 characters' }, { status: 400 })

  const existing = await getPrisma().customer.findUnique({ where: { email } })
  if (existing) return NextResponse.json({ error: 'An account with this email already exists' }, { status: 409 })

  const passwordHash = await hashPassword(password)
  const customer = await getPrisma().customer.create({
    data: { id: randomBytes(8).toString('hex'), email, name, passwordHash },
  })

  const sessionToken = await createSession(customer.id)
  const verifyToken = await createVerifyToken(customer.id)
  const origin = req.headers.get('origin') ?? process.env.NEXT_PUBLIC_SITE_URL ?? 'https://lovenrnb.com'
  const verifyUrl = `${origin}/account/verify-email?token=${verifyToken}`
  void sendVerifyEmail(email, name, verifyUrl)

  const res = NextResponse.json({ ok: true, customer: { id: customer.id, name, email, emailVerified: false } })
  res.headers.set('Set-Cookie', sessionCookieValue(sessionToken))
  return res
}
