import { NextRequest, NextResponse } from 'next/server'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const FAMILY = /^[a-z0-9-]{1,40}$/

/** One structured log line per phone, with no buyer details. */
export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => null) as {
    applePay?: unknown
    googlePay?: unknown
    link?: unknown
    ua_family?: unknown
    kind?: unknown
    error?: unknown
  } | null
  const uaFamily = typeof body?.ua_family === 'string' && FAMILY.test(body.ua_family) ? body.ua_family : 'other'
  const kind = body?.kind === 'load_error' ? 'wallet_load_error' : 'wallet_availability'
  console.log(JSON.stringify({
    level: 'info',
    msg: kind,
    applePay: body?.applePay === true,
    googlePay: body?.googlePay === true,
    link: body?.link === true,
    ua_family: uaFamily,
    ...(typeof body?.error === 'string' && body.error ? { error: body.error.slice(0, 180) } : {}),
  }))
  return NextResponse.json({ ok: true })
}
