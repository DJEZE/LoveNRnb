import { NextRequest, NextResponse } from 'next/server'
import { SESSION_COOKIE, verifySession } from '@/lib/admin/auth'
import {
  parseDoorLimit,
  parseDoorOffset,
  parseDoorSort,
  parseDoorTab,
} from '@/lib/admin/door-list'
import { listDoorOrders } from '@/lib/admin/door-orders'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const token = req.cookies.get(SESSION_COOKIE)?.value ?? ''
  if (!await verifySession(token)) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }
  const { id } = await params

  const { searchParams } = new URL(req.url)
  const result = await listDoorOrders({
    eventId: id,
    tab: parseDoorTab(searchParams.get('tab')),
    sort: parseDoorSort(searchParams.get('sort')),
    query: searchParams.get('q')?.slice(0, 200) ?? '',
    limit: parseDoorLimit(searchParams.get('limit')),
    offset: parseDoorOffset(searchParams.get('offset')),
  })
  if (!result) return NextResponse.json({ error: 'Not found' }, { status: 404 })

  return NextResponse.json({
    event: result.event,
    tab: parseDoorTab(searchParams.get('tab')),
    sort: parseDoorSort(searchParams.get('sort')),
    orders: result.orders,
    hasMore: result.hasMore,
  })
}
