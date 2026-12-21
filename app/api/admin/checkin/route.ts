import { NextRequest, NextResponse } from 'next/server'
import { verifySession, SESSION_COOKIE } from '@/lib/admin/auth'
import { getPrisma } from '@/lib/tickets/db'
import { decideEntry, markCheckedIn } from '@/lib/tickets/entry'
import { typeWindowGate } from '@/lib/tickets/entry-gate'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export async function POST(req: NextRequest) {
  const token = req.cookies.get(SESSION_COOKIE)?.value ?? ''
  const admin = await verifySession(token)
  if (!admin) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const body = await req.json().catch(() => null) as { token?: string; override?: boolean; reason?: string } | null
  if (!body?.token) return NextResponse.json({ error: 'token is required' }, { status: 400 })

  const decision = await decideEntry(body.token)

  if (!decision.ok) {
    // already_checked_in is a special case — still return the ticket for display
    if (decision.reason === 'checked_in' && 'ticketId' in decision) {
      const ticket = await getPrisma().ticket.findUnique({
        where: { id: decision.ticketId },
        include: {
          event: { include: { venue: true } },
          ticketType: true,
          order: true,
        },
      })
      return NextResponse.json({ ok: false, reason: 'already_checked_in', ticket }, { status: 409 })
    }
    return NextResponse.json({ ok: false, reason: decision.reason }, { status: 422 })
  }

  const gate = await typeWindowGate({
    ticketId: decision.ticketId, scannedBy: admin.email, isAdmin: true, override: body.override === true, reason: body.reason,
  })
  if (!gate.ok) return NextResponse.json({ ...gate }, { status: 422 })

  const claimed = await markCheckedIn({
    ticketId: decision.ticketId,
    tokenVersion: decision.tokenVersion,
    checkedInBy: admin.email,
  })
  if (claimed) await gate.afterCheckIn()
  const ticket = await getPrisma().ticket.findUnique({
    where: { id: decision.ticketId },
    include: {
      event: { include: { venue: true } },
      ticketType: true,
      order: true,
    },
  })
  if (!claimed) {
    return NextResponse.json({ ok: false, reason: 'already_checked_in', ticket }, { status: 409 })
  }

  return NextResponse.json({ ok: true, ticket })
}
