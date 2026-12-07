import { NextRequest, NextResponse } from 'next/server'
import { readClerkProfile } from '@/lib/accounts/session'
import { ACCESS_SESSION_TTL_MS, TICKET_ACCESS_COOKIE } from '@/lib/tickets/access-code'
import { deliverAccessEmail } from '@/lib/tickets/access-mail'
import { readAccessSession } from '@/lib/tickets/lookup'
import { siteOrigin } from '@/lib/tickets/config'
import { clientIp } from '@/lib/tickets/rate-limit'
import { acceptTransfer } from '@/lib/tickets/transfer'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const DENIED = 'This transfer can\'t be accepted.'

function withSession(response: NextResponse, token: string) {
  response.cookies.set(TICKET_ACCESS_COOKIE, token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    maxAge: Math.floor(ACCESS_SESSION_TTL_MS / 1000),
  })
  return response
}

export async function POST(req: NextRequest) {
  const contentType = req.headers.get('content-type') ?? ''
  let token = ''
  let code = ''
  let email = ''
  let transferId = ''
  let form = false
  if (contentType.includes('application/json')) {
    const body = await req.json().catch(() => null) as {
      token?: unknown
      code?: unknown
      email?: unknown
      transferId?: unknown
    } | null
    token = typeof body?.token === 'string' ? body.token : ''
    code = typeof body?.code === 'string' ? body.code : ''
    email = typeof body?.email === 'string' ? body.email : ''
    transferId = typeof body?.transferId === 'string' ? body.transferId : ''
  } else {
    form = true
    const data = await req.formData().catch(() => null)
    token = String(data?.get('token') ?? '')
    code = String(data?.get('code') ?? '')
    email = String(data?.get('email') ?? '')
    transferId = String(data?.get('transferId') ?? '')
  }
  const profile = await readClerkProfile()
  const clerkVerifiedEmail = profile?.primaryEmailVerified ? profile.primaryEmail : null
  const session = await readAccessSession(req.cookies.get(TICKET_ACCESS_COOKIE)?.value)
  try {
    const result = await acceptTransfer({
      token,
      code,
      email,
      transferId,
      clerkVerifiedEmail,
      sessionEmail: session?.email ?? null,
      ip: clientIp(req.headers.get('x-forwarded-for'), req.headers.get('x-real-ip')),
      origin: siteOrigin(),
      send: deliverAccessEmail,
    })
    if (!result.ok) {
      if (form) return NextResponse.redirect(new URL('/find-tickets/transfer?check=1', req.url))
      return NextResponse.json({ message: DENIED }, { status: 400 })
    }
    const response = form
      ? NextResponse.redirect(new URL('/find-tickets', req.url))
      : NextResponse.json({ ok: true })
    return withSession(response, result.sessionToken)
  } catch (error) {
    console.error(JSON.stringify({
      level: 'error',
      msg: 'ticket_transfer_accept_failed',
      error: error instanceof Error ? error.message : 'accept failed',
    }))
    if (form) return NextResponse.redirect(new URL('/find-tickets/transfer?check=1', req.url))
    return NextResponse.json({ message: DENIED }, { status: 400 })
  }
}
