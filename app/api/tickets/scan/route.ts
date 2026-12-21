import { NextRequest, NextResponse } from 'next/server'
import { verifySession, verifyScannerToken, SESSION_COOKIE, SCANNER_COOKIE } from '@/lib/admin/auth'
import { decideEntry, markCheckedIn } from '@/lib/tickets/entry'
import { getPrisma } from '@/lib/tickets/db'
import { scanWindowStatus } from '@/lib/tickets/scan-window'
import { typeWindowGate } from '@/lib/tickets/entry-gate'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

async function caller(req: NextRequest): Promise<{ adminEmail: string } | { scanner: true } | null> {
  const adminToken = req.cookies.get(SESSION_COOKIE)?.value ?? ''
  const admin = adminToken ? await verifySession(adminToken) : null
  if (admin) return { adminEmail: admin.email }
  const scannerToken = req.cookies.get(SCANNER_COOKIE)?.value ?? ''
  if (scannerToken && await verifyScannerToken(scannerToken)) return { scanner: true }
  return null
}

export async function POST(req: NextRequest) {
  const who = await caller(req)
  if (!who) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  const body = await req.json().catch(() => null) as { token?: string; override?: boolean; reason?: string } | null
  if (!body?.token) {
    return NextResponse.json({ error: 'Missing token' }, { status: 400 })
  }

  const decision = await decideEntry(body.token)

  if (!decision.ok) {
    return NextResponse.json({ ok: false, reason: decision.reason }, { status: 200 })
  }

  // The ticket type's own entry window (e.g. "valid until 10:30 PM"), checked with the server's clock.
  const gate = await typeWindowGate({
    ticketId: decision.ticketId,
    scannedBy: 'adminEmail' in who ? who.adminEmail : 'scanner',
    isAdmin: 'adminEmail' in who,
    override: body.override === true,
    reason: body.reason,
  })
  if (!gate.ok) return NextResponse.json({ ...gate }, { status: 200 })

  const prisma = getPrisma()
  const event = await prisma.event.findUnique({
    where: { id: decision.eventId },
    include: { venue: { select: { timezone: true } } },
  })
  const window = scanWindowStatus(new Date(), {
    opensAt: event?.scanOpensAt ?? null,
    cutoffAt: event?.scanCutoffAt ?? null,
    timeZone: event?.venue.timezone ?? 'America/Chicago',
  })
  const adminOverride = body.override === true && 'adminEmail' in who
  if (!window.open && !adminOverride) {
    return NextResponse.json({ ok: false, reason: 'scan_closed', message: window.message }, { status: 200 })
  }

  const claimed = await markCheckedIn({
    ticketId: decision.ticketId,
    tokenVersion: decision.tokenVersion,
    checkedInBy: 'adminEmail' in who ? who.adminEmail : null,
  })
  if (!claimed) {
    return NextResponse.json({ ok: false, reason: 'checked_in' }, { status: 200 })
  }
  await gate.afterCheckIn()
  if (!window.open && adminOverride) {
    await prisma.scanOverride.create({
      data: {
        ticketId: decision.ticketId,
        eventId: decision.eventId,
        adminEmail: who.adminEmail,
      },
    })
  }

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
