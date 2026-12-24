import { NextResponse, type NextRequest } from 'next/server'
import { reconcileSession } from '@/lib/fiftyfridays/confirm'
import { ensureSessions, loadExperience, loadSessions } from '@/lib/fiftyfridays/store'
import { queueAttendance, runSyncJobs } from '@/lib/fiftyfridays/sync'
import { addDays, localDate } from '@/lib/fiftyfridays/time'
import { bearerAuthorized } from '@/lib/security/compare'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'
export const maxDuration = 60

/** Daily: open the next Friday, catch up refunds and check-ins, and send waiting Brevo / Laylo updates. */
export async function GET(req: NextRequest) {
  if (!bearerAuthorized(req.headers.get('authorization'), process.env.CRON_SECRET)) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  if (!await loadExperience()) return NextResponse.json({ ok: true, skipped: 'SQL not run' })
  const { created } = await ensureSessions()
  const today = localDate(new Date())
  for (const s of await loadSessions()) {
    if (s.date < addDays(today, -35)) continue
    await reconcileSession(s.id)
    if (s.date < today) await queueAttendance(s.id)
  }
  return NextResponse.json({ ok: true, created, sync: await runSyncJobs(100) })
}
