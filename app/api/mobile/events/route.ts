import { NextResponse } from 'next/server'
import { loadMobileEvents } from '@/lib/mobile-events'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export async function GET(req: Request) {
  const events = await loadMobileEvents(new URL(req.url).origin)
  return NextResponse.json(
    { events },
    { headers: { 'Cache-Control': 'public, s-maxage=60, stale-while-revalidate=300' } },
  )
}
