import { NextRequest, NextResponse } from 'next/server'
import { randomBytes } from 'crypto'
import { getPrisma } from '@/lib/tickets/db'
import { createSession, sessionCookieValue } from '@/lib/customer/auth'
import { exchangeGoogleCode } from '@/lib/customer/google'

export const runtime = 'nodejs'

export async function GET(req: NextRequest) {
  const url = new URL(req.url)
  const code = url.searchParams.get('code')
  const state = url.searchParams.get('state')
  const storedState = req.cookies.get('google_state')?.value
  const origin = url.origin

  if (!code || !state || state !== storedState) {
    return NextResponse.redirect(new URL('/account/login?error=google_failed', url.origin))
  }

  const profile = await exchangeGoogleCode(code, origin)
  if (!profile) {
    return NextResponse.redirect(new URL('/account/login?error=google_failed', url.origin))
  }

  // Find or create customer
  let customer = await getPrisma().customer.findFirst({
    where: { OR: [{ googleId: profile.id }, { email: profile.email }] },
  })

  if (!customer) {
    customer = await getPrisma().customer.create({
      data: {
        id: randomBytes(8).toString('hex'),
        email: profile.email,
        name: profile.name,
        googleId: profile.id,
        emailVerified: true,
      },
    })
  } else if (!customer.googleId) {
    // Link Google ID to existing account
    customer = await getPrisma().customer.update({
      where: { id: customer.id },
      data: { googleId: profile.id, emailVerified: true },
    })
  }

  const sessionToken = await createSession(customer.id)
  const res = NextResponse.redirect(new URL('/account', url.origin))
  res.headers.set('Set-Cookie', sessionCookieValue(sessionToken))
  res.cookies.delete('google_state')
  return res
}
