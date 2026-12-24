import { NextRequest, NextResponse } from 'next/server'
import { refreshSite } from '@/lib/fhg/settings'
import { retrySubscribers } from '@/lib/fhg/subscribers'
import { syncYoutubeSources } from '@/lib/fhg/youtube'
import { bearerAuthorized } from '@/lib/security/compare'

export const dynamic = 'force-dynamic'
export const maxDuration = 60

/** Daily: new videos from the connected YouTube channels, and sign-ups that have not reached Brevo or Laylo yet. */
export async function GET(req: NextRequest) {
  if (!bearerAuthorized(req.headers.get('authorization'), process.env.CRON_SECRET)) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  const youtube = await syncYoutubeSources().catch((e: unknown) => ({ added: 0, removed: 0, errors: [e instanceof Error ? e.message.slice(0, 160) : 'failed'] }))
  const subscribers = await retrySubscribers()
  refreshSite()
  console.log('[fifty-sync cron]', { added: youtube.added, removed: youtube.removed, errors: youtube.errors.length, subscribers })
  return NextResponse.json({ ok: youtube.errors.length === 0, youtube, subscribers })
}
