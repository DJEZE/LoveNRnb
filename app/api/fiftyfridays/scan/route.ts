import { NextResponse, type NextRequest } from 'next/server'
import { can, currentViewer } from '@/lib/fiftyfridays/access'
import { reconcileSession } from '@/lib/fiftyfridays/confirm'
import { doorSession } from '@/lib/fiftyfridays/door'
import { decideEntry, markCheckedIn } from '@/lib/tickets/entry'
import { typeWindowGate } from '@/lib/tickets/entry-gate'
import { getPrisma } from '@/lib/tickets/db'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

/** Door scans for the FIFTY FRIDAYS team. Only tonight's tickets: a ticket for another Friday or event is refused. */
export async function POST(req: NextRequest) {
  const viewer = await currentViewer()
  if (!viewer || !can(viewer, 'door')) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  const body = (await req.json().catch(() => null)) as { token?: string } | null
  if (!body?.token) return NextResponse.json({ error: 'Missing token' }, { status: 400 })
  const tonight = await doorSession()
  if (!tonight) return NextResponse.json({ ok: false, reason: 'wrong_event', message: 'There is no FIFTY FRIDAYS tonight.' })
  const d = await decideEntry(body.token)
  if (!d.ok) return NextResponse.json({ ok: false, reason: d.reason })
  if (d.eventId !== tonight.eventId) return NextResponse.json({ ok: false, reason: 'wrong_event', message: 'This ticket is not for FIFTY FRIDAYS tonight.' })
  const gate = await typeWindowGate({ ticketId: d.ticketId, scannedBy: viewer.email, isAdmin: false })
  if (!gate.ok) return NextResponse.json(gate)
  if (!await markCheckedIn({ ticketId: d.ticketId, tokenVersion: d.tokenVersion, checkedInBy: viewer.email })) return NextResponse.json({ ok: false, reason: 'checked_in' })
  await reconcileSession(tonight.id).catch(() => undefined)
  const t = await getPrisma().ticket.findUnique({ where: { id: d.ticketId }, include: { ticketType: { select: { name: true } }, order: { select: { name: true, publicNumber: true } } } })
  return NextResponse.json({ ok: true, ticket: { id: d.ticketId, name: t?.order.name ?? '', publicNumber: t?.order.publicNumber ?? '', tierName: t?.ticketType.name ?? '' } })
}
