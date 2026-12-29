import { NextResponse } from 'next/server'
import { loadEventOverview } from '@/lib/admin/event-overview'
import { requireStaff } from '@/lib/staff/role'
import { getPrisma } from '@/lib/tickets/db'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

/** Event Overview in the app. Admins only: it shows revenue, so door staff are refused. */
export async function GET(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  const guard = await requireStaff(['admin'])
  if (!guard.ok) return NextResponse.json({ error: guard.error }, { status: guard.status })
  const overview = await loadEventOverview((await ctx.params).id)
  if (!overview) return NextResponse.json({ error: 'Event not found' }, { status: 404 })
  return NextResponse.json(overview, { headers: { 'Cache-Control': 'private, no-store' } })
}

/** Turns Tap to Pay on or off for the event. */
export async function PATCH(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const guard = await requireStaff(['admin'])
  if (!guard.ok) return NextResponse.json({ error: guard.error }, { status: guard.status })
  const body = await req.json().catch(() => null) as { inPersonPaymentsEnabled?: unknown } | null
  if (typeof body?.inPersonPaymentsEnabled !== 'boolean') return NextResponse.json({ error: 'Bad request' }, { status: 400 })
  const { id } = await ctx.params
  const updated = await getPrisma().event.updateMany({ where: { id }, data: { inPersonPaymentsEnabled: body.inPersonPaymentsEnabled } })
  if (updated.count === 0) return NextResponse.json({ error: 'Event not found' }, { status: 404 })
  return NextResponse.json({ inPersonPaymentsEnabled: body.inPersonPaymentsEnabled }, { headers: { 'Cache-Control': 'no-store' } })
}
