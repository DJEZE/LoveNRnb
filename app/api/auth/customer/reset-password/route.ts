import { NextRequest, NextResponse } from 'next/server'
import { consumeResetToken, createSession, sessionCookieValue } from '@/lib/customer/auth'
import { getPrisma } from '@/lib/tickets/db'

export const runtime = 'nodejs'

export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => null) as { token?: string; password?: string } | null
  if (!body) return NextResponse.json({ error: 'Bad request' }, { status: 400 })

  const { token = '', password = '' } = body
  if (!token) return NextResponse.json({ error: 'Token is required' }, { status: 400 })
  if (password.length < 8) return NextResponse.json({ error: 'Password must be at least 8 characters' }, { status: 400 })

  const tokenRow = await getPrisma().passwordResetToken.findUnique({ where: { token } })
  if (!tokenRow || tokenRow.expiresAt < new Date() || tokenRow.usedAt) {
    return NextResponse.json({ error: 'Invalid or expired reset link' }, { status: 400 })
  }

  const ok = await consumeResetToken(token, password)
  if (!ok) return NextResponse.json({ error: 'Could not reset password' }, { status: 400 })

  const sessionToken = await createSession(tokenRow.customerId)
  const customer = await getPrisma().customer.findUnique({ where: { id: tokenRow.customerId } })
  const res = NextResponse.json({ ok: true, customer: { name: customer?.name, email: customer?.email } })
  res.headers.set('Set-Cookie', sessionCookieValue(sessionToken))
  return res
}
