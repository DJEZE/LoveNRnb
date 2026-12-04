import { NextRequest, NextResponse } from 'next/server'
import { verifySession, SESSION_COOKIE } from '@/lib/admin/auth'
import { getPrisma } from '@/lib/tickets/db'
import { decideEntry } from '@/lib/tickets/entry'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export async function POST(req: NextRequest) {
  const token = req.cookies.get(SESSION_COOKIE)?.value ?? ''
  const admin = await verifySession(token)
  if (!admin) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const body = await req.json().catch(() => null) as { token?: string } | null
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

  // Perform the check-in
  const ticket = await getPrisma().ticket.update({
    where: { id: decision.ticketId },
    data: {
      status: 'checked_in',
      checkedInAt: new Date(),
      checkedInBy: admin.email,
    },
    include: {
      event: { include: { venue: true } },
      ticketType: true,
      order: true,
    },
  })

  return NextResponse.json({ ok: true, ticket })
}
