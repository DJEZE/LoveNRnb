import { NextRequest, NextResponse } from 'next/server'
import { parseClerkEvent } from '@/lib/accounts/clerk-event'
import { verifySvixSignature } from '@/lib/accounts/svix'
import { applyClerkDelivery } from '@/lib/accounts/sync'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export async function POST(req: NextRequest) {
  const secret = process.env.CLERK_WEBHOOK_SIGNING_SECRET || ''
  const body = await req.text()
  const id = req.headers.get('svix-id') ?? ''
  const timestamp = req.headers.get('svix-timestamp') ?? ''
  const signature = req.headers.get('svix-signature') ?? ''
  if (!secret) {
    console.error(JSON.stringify({ level: 'error', msg: 'clerk_webhook_rejected', reason: 'missing_signing_secret' }))
    return NextResponse.json({ error: 'Missing webhook secret' }, { status: 400 })
  }
  if (!verifySvixSignature({ secret, id, timestamp, signature, body })) {
    return NextResponse.json({ error: 'Invalid signature' }, { status: 400 })
  }
  const parsed = parseClerkEvent(body, id)
  if (!parsed.ok) return NextResponse.json({ ignored: true })
  try {
    const result = await applyClerkDelivery(parsed.event)
    return NextResponse.json({ ok: true, duplicate: result.duplicate })
  } catch (error) {
    console.error(JSON.stringify({
      level: 'error',
      msg: 'clerk_webhook_failed',
      error: error instanceof Error ? error.message : 'Clerk webhook failed',
    }))
    return NextResponse.json({ error: 'Webhook processing failed' }, { status: 500 })
  }
}
