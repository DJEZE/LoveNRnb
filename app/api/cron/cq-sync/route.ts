import { NextRequest, NextResponse } from 'next/server'
import { syncCQChannel } from '@/lib/closequarterz/youtube-sync'

export const dynamic = 'force-dynamic'

export async function GET(req: NextRequest) {
  const secret = req.headers.get('authorization')?.replace('Bearer ', '')
  if (secret !== process.env.CRON_SECRET) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  try {
    const result = await syncCQChannel()
    console.log('[cq-sync cron]', result)
    return NextResponse.json({ ok: true, ...result })
  } catch (err) {
    console.error('[cq-sync cron] error:', err)
    return NextResponse.json({ error: String(err) }, { status: 500 })
  }
}
