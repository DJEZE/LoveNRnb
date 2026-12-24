import type { NextRequest } from 'next/server'
import { runTicketEmailRetry } from '@/lib/tickets/email-retry-cron'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'
export const maxDuration = 60

export async function GET(req: NextRequest) {
  return runTicketEmailRetry(req.headers.get('authorization'))
}
