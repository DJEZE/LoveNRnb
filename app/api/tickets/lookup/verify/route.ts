import { NextRequest, NextResponse } from 'next/server'
import { ACCESS_SESSION_TTL_MS, INVALID_ACCESS_MESSAGE, TICKET_ACCESS_COOKIE } from '@/lib/tickets/access-code'
import { verifyTicketAccess } from '@/lib/tickets/lookup'
import { clientIp } from '@/lib/tickets/rate-limit'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

function cookie(response: NextResponse, token: string) {
  response.cookies.set(TICKET_ACCESS_COOKIE, token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    maxAge: Math.floor(ACCESS_SESSION_TTL_MS / 1000),
  })
}

export async function POST(req: NextRequest) {
  const contentType = req.headers.get('content-type') ?? ''
  let email = ''
  let code = ''
  let token = ''
  let form = false
  if (contentType.includes('application/json')) {
    const body = await req.json().catch(() => null) as { email?: unknown; code?: unknown; token?: unknown } | null
    email = typeof body?.email === 'string' ? body.email : ''
    code = typeof body?.code === 'string' ? body.code : ''
    token = typeof body?.token === 'string' ? body.token : ''
  } else {
    form = true
    const data = await req.formData().catch(() => null)
    email = String(data?.get('email') ?? '')
    code = String(data?.get('code') ?? '')
    token = String(data?.get('token') ?? '')
  }
  const ip = clientIp(req.headers.get('x-forwarded-for'), req.headers.get('x-real-ip'))
  try {
    const result = await verifyTicketAccess({ email, code, token, ip })
    if (!result.ok) {
      if (form) return NextResponse.redirect(new URL('/find-tickets?check=1', req.url))
      return NextResponse.json({ message: INVALID_ACCESS_MESSAGE }, { status: 400 })
    }
    const response = form
      ? NextResponse.redirect(new URL('/find-tickets', req.url))
      : NextResponse.json({ ok: true })
    cookie(response, result.sessionToken)
    return response
  } catch (error) {
    console.error(JSON.stringify({
      level: 'error',
      msg: 'ticket_verify_failed',
      error: error instanceof Error ? error.message : 'verify failed',
    }))
    if (form) return NextResponse.redirect(new URL('/find-tickets?check=1', req.url))
    return NextResponse.json({ message: INVALID_ACCESS_MESSAGE }, { status: 400 })
  }
}
