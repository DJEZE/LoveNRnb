import { NextRequest, NextResponse } from 'next/server'
import { verifySession, verifyScannerToken, SESSION_COOKIE, SCANNER_COOKIE } from '@/lib/admin/auth'
import { decideEntry } from '@/lib/tickets/entry'
import { getPrisma } from '@/lib/tickets/db'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

async function isAuthorized(req: NextRequest): Promise<boolean> {
  const adminToken = req.cookies.get(SESSION_COOKIE)?.value ?? ''
  if (adminToken && await verifySession(adminToken)) return true
  const scannerToken = req.cookies.get(SCANNER_COOKIE)?.value ?? ''
  if (scannerToken && await verifyScannerToken(scannerToken)) return true
  return false
}

export async function POST(req: NextRequest) {
  if (!await isAuthorized(req)) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  const body = await req.json().catch(() => null) as { token?: string } | null
  if (!body?.token) {
    return NextResponse.json({ error: 'Missing token' }, { status: 400 })
  }

  const decision = await decideEntry(body.token)

  if (!decision.ok) {
    return NextResponse.json({ ok: false, reason: decision.reason }, { status: 200 })
  }

  await getPrisma().ticket.update({
    where: { id: decision.ticketId },
    data: { status: 'checked_in', checkedInAt: new Date() },
  })

  const ticket = await getPrisma().ticket.findUnique({
    where: { id: decision.ticketId },
    include: {
      ticketType: { select: { name: true } },
      order: { select: { name: true, publicNumber: true } },
    },
  })

  return NextResponse.json({
    ok: true,
    ticket: {
      id: decision.ticketId,
      name: ticket?.order.name ?? '',
      publicNumber: ticket?.order.publicNumber ?? '',
      tierName: ticket?.ticketType.name ?? '',
    },
  })
}
