import { NextRequest, NextResponse } from 'next/server'
import { randomBytes } from 'crypto'
import { googleEnabled, googleAuthUrl } from '@/lib/customer/google'

export const runtime = 'nodejs'

export async function GET(req: NextRequest) {
  if (!googleEnabled()) {
    return NextResponse.redirect(new URL('/account/login?error=google_unavailable', req.url))
  }
  const state = randomBytes(16).toString('hex')
  const origin = new URL(req.url).origin
  const redirectUrl = googleAuthUrl(origin, state)
  const res = NextResponse.redirect(redirectUrl)
  res.cookies.set('google_state', state, { httpOnly: true, sameSite: 'lax', maxAge: 300, path: '/' })
  return res
}
