import { NextRequest, NextResponse } from 'next/server'
import { confirmClaim, sendClaimCodeWithBrevo, startClaim, type ClaimResult } from '@/lib/accounts/claim'
import { readClerkProfile } from '@/lib/accounts/session'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export async function POST(req: NextRequest) {
  const profile = await readClerkProfile()
  if (!profile) return NextResponse.json({ error: 'Not logged in' }, { status: 401 })
  const body = await req.json().catch(() => null) as { orderNumber?: unknown; code?: unknown } | null
  const orderNumber = typeof body?.orderNumber === 'string' ? body.orderNumber : ''
  if (!orderNumber.trim()) {
    return NextResponse.json({ error: 'Enter the order number from your ticket email.' }, { status: 400 })
  }
  const code = typeof body?.code === 'string' ? body.code : ''
  try {
    const result = code.trim()
      ? await confirmClaim({ profile, orderNumber, code })
      : await startClaim({ profile, orderNumber, send: sendClaimCodeWithBrevo })
    return claimResponse(result)
  } catch (error) {
    console.error(JSON.stringify({
      level: 'error',
      msg: 'order_claim_failed',
      error: error instanceof Error ? error.message : 'claim failed',
    }))
    return NextResponse.json({ error: 'We could not claim that order.' }, { status: 500 })
  }
}

function claimResponse(result: ClaimResult) {
  if (result.ok) return NextResponse.json({ status: result.status })
  if (result.error === 'rate_limited') {
    const headers = result.retryAt
      ? { 'Retry-After': String(Math.max(1, Math.ceil((result.retryAt.getTime() - Date.now()) / 1000))) }
      : undefined
    return NextResponse.json({ error: 'Too many attempts. Wait a few minutes and try again.' }, { status: 429, headers })
  }
  if (result.error === 'mail_unavailable') {
    return NextResponse.json({ error: 'We could not email a code. Try again later.' }, { status: 503 })
  }
  if (result.error === 'invalid_code') {
    return NextResponse.json({ error: 'That code is not valid.' }, { status: 400 })
  }
  return NextResponse.json({ error: 'We could not match that order.' }, { status: 400 })
}
