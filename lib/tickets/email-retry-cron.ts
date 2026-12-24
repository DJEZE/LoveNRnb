import { NextResponse } from 'next/server'
import { bearerAuthorized } from '@/lib/security/compare'
import { retryDueTicketEmails } from './email'

type Retry = () => Promise<{ id: string; action: string }[]>

/** Scheduled retry of confirmation emails that did not send. Only counts are logged or returned, never who they are for. */
export async function runTicketEmailRetry(authorization: string | null, retry: Retry = retryDueTicketEmails): Promise<NextResponse> {
  if (!bearerAuthorized(authorization, process.env.CRON_SECRET)) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  try {
    const results = await retry()
    const count = (action: string) => results.filter((r) => r.action === action).length
    const counts = { due: results.length, sent: count('sent'), failed: count('failed'), skipped: count('skip') + count('missing') }
    if (counts.failed > 0) console.error(JSON.stringify({ level: 'error', msg: 'ticket_email_retry_failures', ...counts }))
    else if (counts.due > 0) console.log(JSON.stringify({ level: 'info', msg: 'ticket_email_retry', ...counts }))
    return NextResponse.json({ ok: true, ...counts })
  } catch (error) {
    // The message could quote an order, so only the kind of error is logged.
    console.error(JSON.stringify({ level: 'error', msg: 'ticket_email_retry_cron_failed', error: error instanceof Error ? error.name : 'unknown' }))
    return NextResponse.json({ error: 'Retry failed' }, { status: 500 })
  }
}
