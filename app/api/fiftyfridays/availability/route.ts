import { NextResponse, type NextRequest } from 'next/server'
import { publicFridays, publicNight } from '@/lib/fiftyfridays/public'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export async function GET(req: NextRequest) {
  const { fridays } = await publicFridays()
  const f = fridays.find((x) => x.date === req.nextUrl.searchParams.get('date'))
  if (!f) return NextResponse.json({ error: 'Not found' }, { status: 404 })
  return NextResponse.json(await publicNight(f), { headers: { 'Cache-Control': 'no-store' } })
}
