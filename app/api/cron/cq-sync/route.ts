import { NextRequest, NextResponse } from 'next/server'
import { syncCQChannel } from '@/lib/closequarterz/youtube-sync'
import { bearerAuthorized } from '@/lib/security/compare'

export const dynamic = 'force-dynamic'

export async function GET(req: NextRequest) {
  if (!bearerAuthorized(req.headers.get('authorization'), process.env.CRON_SECRET)) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  try {
    const result = await syncCQChannel()
    console.log('[cq-sync cron]', { imported: result.imported, updated: result.updated, skipped: result.skipped, errors: result.errors.length })
    return NextResponse.json({ ok: true, ...result })
  } catch (err) {
    console.error(JSON.stringify({
      level: 'error',
      msg: 'cq_sync_cron_failed',
      error: err instanceof Error ? err.message : 'sync failed',
    }))
    return NextResponse.json({ error: 'Sync failed' }, { status: 500 })
  }
}
