import { notRecurring } from '@/lib/fiftyfridays/config'
import crypto from 'node:crypto'
import { Prisma } from '@prisma/client'
import { getPrisma } from '@/lib/tickets/db'
import { decideEntry, markCheckedIn } from '@/lib/tickets/entry'
import { loadPublicKeys, loadSigningKeys, signTicketToken, verifyTicketToken } from '@/lib/tickets/qr'
import { scanWindowStatus } from '@/lib/tickets/scan-window'
import { typeWindowGate } from '@/lib/tickets/entry-gate'
import { checkTypeScanWindow, loadTypeScanRules } from '@/lib/tickets/type-scan-window'

export { DOOR_PLACEHOLDER_DOMAIN, doorPlaceholderEmail, isDoorPlaceholderEmail } from './door-email'

export function sha256Hex(value: string): string {
  return crypto.createHash('sha256').update(value).digest('hex')
}

export type DoorEvent = { id: string; slug: string; name: string; startsAt: string; city: string | null }

/** Published events from yesterday on. A door crew works the night of, so keep last night's in the list. */
export async function listDoorEvents(now = new Date()): Promise<DoorEvent[]> {
  const since = new Date(now.getTime() - 36 * 60 * 60 * 1000)
  const events = await getPrisma().event.findMany({
    // Only tonight's FIFTY FRIDAYS, not every Friday in the booking window.
    where: { status: 'published', startsAt: { gte: since }, OR: [notRecurring, { startsAt: { lte: new Date(now.getTime() + 18 * 60 * 60 * 1000) } }] },
    orderBy: { startsAt: 'asc' },
    take: 40,
    include: { venue: { select: { city: true } } },
  })
  return events.map(toDoorEvent)
}

function toDoorEvent(e: { id: string; slug: string; name: string; startsAt: Date; venue: { city: string } | null }): DoorEvent {
  return { id: e.id, slug: e.slug, name: e.name, startsAt: e.startsAt.toISOString(), city: e.venue?.city ?? null }
}

/** A door staff member's one event, whatever its date, or an empty list when nothing is assigned. */
export async function assignedDoorEvents(eventId: string | null): Promise<DoorEvent[]> {
  if (!eventId) return []
  const event = await getPrisma().event.findUnique({ where: { id: eventId }, include: { venue: { select: { city: true } } } })
  return event ? [toDoorEvent(event)] : []
}

/** The event a genuine QR code belongs to. Null when the code isn't one of our signed tickets. */
export function eventOfToken(token: string): string | null {
  const verified = verifyTicketToken(token, loadPublicKeys())
  return verified.ok ? verified.payload.eid : null
}

export type DoorCacheTicket = {
  id: string
  hash: string
  name: string
  tier: string
  orderNumber: string
  checkedIn: boolean
  /** Ticket type has its own entry window: the phone must not approve it offline. */
  restricted?: boolean
}

/**
 * Every issued or checked-in ticket for the event. `hash` is sha256 of the signed QR text, so the phone
 * can match a scan with no network and no private key. Void or refunded tickets are left out, so they
 * read as "not valid" offline too.
 */
export async function doorTicketCache(eventId: string): Promise<{ tickets: DoorCacheTicket[]; generatedAt: string }> {
  const rows = await getPrisma().ticket.findMany({
    where: { eventId, status: { in: ['issued', 'checked_in'] } },
    include: {
      ticketType: { select: { name: true } },
      order: { select: { publicNumber: true, name: true } },
    },
    take: 20000,
  })
  const keys = loadSigningKeys()
  const rules = await loadTypeScanRules(getPrisma(), Array.from(new Set(rows.map((row) => row.ticketTypeId))))
  const tickets: DoorCacheTicket[] = []
  for (const row of rows) {
    let token: string
    try {
      token = signTicketToken({ tid: row.id, eid: row.eventId, v: row.tokenVersion, kid: keys.kid }, keys)
    } catch {
      continue
    }
    tickets.push({
      id: row.id,
      hash: sha256Hex(token),
      name: row.ownerName || row.order.name,
      tier: row.ticketType.name,
      orderNumber: row.order.publicNumber,
      checkedIn: row.status === 'checked_in',
      ...(rules.has(row.ticketTypeId) ? { restricted: true } : {}),
    })
  }
  return { tickets, generatedAt: new Date().toISOString() }
}

export type DoorScanResult =
  | { ok: true; ticket: { id: string; name: string; tier: string; orderNumber: string } }
  | { ok: false; reason: string; message?: string; ticketType?: string; window?: string; scanTime?: string; canOverride?: boolean }

/**
 * Checks in one valid ticket: its type's entry window, the event's scan window, then the one-winner update.
 * Shared by QR scans and by name check-ins from the Orders tab. Returns null when it worked, or why it didn't.
 */
export async function checkInTicket(input: {
  ticketId: string
  tokenVersion: number
  eventId: string
  staffEmail: string | null
  canOverride: boolean
  override?: boolean
  reason?: string
}): Promise<Extract<DoorScanResult, { ok: false }> | null> {
  const gate = await typeWindowGate({
    ticketId: input.ticketId,
    scannedBy: input.staffEmail,
    isAdmin: input.canOverride,
    override: input.override === true,
    reason: input.reason,
  })
  if (!gate.ok) return { ...gate }

  const prisma = getPrisma()
  const event = await prisma.event.findUnique({
    where: { id: input.eventId },
    include: { venue: { select: { timezone: true } } },
  })
  const window = scanWindowStatus(new Date(), {
    opensAt: event?.scanOpensAt ?? null,
    cutoffAt: event?.scanCutoffAt ?? null,
    timeZone: event?.venue.timezone ?? 'America/Chicago',
  })
  const override = input.override === true && input.canOverride
  if (!window.open && !override) return { ok: false, reason: 'scan_closed', message: window.message ?? undefined }

  const claimed = await markCheckedIn({
    ticketId: input.ticketId,
    tokenVersion: input.tokenVersion,
    checkedInBy: input.staffEmail,
  })
  if (!claimed) return { ok: false, reason: 'checked_in' }
  await gate.afterCheckIn()
  if (!window.open && override && input.staffEmail) {
    await prisma.scanOverride.create({
      data: { ticketId: input.ticketId, eventId: input.eventId, adminEmail: input.staffEmail },
    })
  }
  return null
}

/** Online scan: the same signature + state checks as the website scanner, plus a wrong-event check. */
export async function doorScan(input: {
  token: string
  eventId: string
  staffEmail: string | null
  canOverride: boolean
  override?: boolean
  reason?: string
}): Promise<DoorScanResult> {
  const decision = await decideEntry(input.token)
  if (!decision.ok) return { ok: false, reason: decision.reason }
  if (decision.eventId !== input.eventId) return { ok: false, reason: 'wrong_event' }

  const blocked = await checkInTicket({ ...input, ticketId: decision.ticketId, tokenVersion: decision.tokenVersion, eventId: decision.eventId })
  if (blocked) return blocked
  const ticket = await getPrisma().ticket.findUnique({
    where: { id: decision.ticketId },
    include: { ticketType: { select: { name: true } }, order: { select: { name: true, publicNumber: true } } },
  })
  return {
    ok: true,
    ticket: {
      id: decision.ticketId,
      name: ticket?.ownerName || ticket?.order.name || '',
      tier: ticket?.ticketType.name ?? '',
      orderNumber: ticket?.order.publicNumber ?? '',
    },
  }
}

export type SyncOutcome = 'synced' | 'already_checked_in' | 'not_valid' | 'entry_window_closed'

/** Replays check-ins that were scanned offline. Same one-winner update as a live scan. */
export async function syncOfflineScans(input: {
  eventId: string
  staffEmail: string | null
  scans: { ticketId: string; scannedAt?: string }[]
}): Promise<{ ticketId: string; outcome: SyncOutcome }[]> {
  const prisma = getPrisma()
  const out: { ticketId: string; outcome: SyncOutcome }[] = []
  const now = new Date()
  const ids = input.scans.slice(0, 500).map((s) => s.ticketId)
  const types = await prisma.ticket.findMany({
    where: { id: { in: ids }, eventId: input.eventId },
    select: { id: true, ticketTypeId: true, event: { select: { venue: { select: { timezone: true } } } } },
  })
  const typeOf = new Map(types.map((t) => [t.id, t]))
  const rules = await loadTypeScanRules(prisma, Array.from(new Set(types.map((t) => t.ticketTypeId))))
  for (const scan of input.scans.slice(0, 500)) {
    // A ticket type with its own entry window is judged by the server's clock, never the phone's.
    const typed = typeOf.get(scan.ticketId)
    const rule = typed ? rules.get(typed.ticketTypeId) ?? null : null
    if (typed && rule && !checkTypeScanWindow(rule, now, typed.event.venue?.timezone || 'America/Chicago').ok) {
      out.push({ ticketId: scan.ticketId, outcome: 'entry_window_closed' })
      continue
    }
    const updated = await prisma.ticket.updateMany({
      where: { id: scan.ticketId, eventId: input.eventId, status: 'issued' },
      data: {
        status: 'checked_in',
        checkedInAt: scan.scannedAt && !Number.isNaN(Date.parse(scan.scannedAt)) ? new Date(scan.scannedAt) : new Date(),
        checkedInBy: input.staffEmail,
      },
    })
    if (updated.count === 1) {
      out.push({ ticketId: scan.ticketId, outcome: 'synced' })
      continue
    }
    const t = await prisma.ticket.findFirst({ where: { id: scan.ticketId, eventId: input.eventId }, select: { status: true } })
    out.push({ ticketId: scan.ticketId, outcome: t?.status === 'checked_in' ? 'already_checked_in' : 'not_valid' })
  }
  return out
}

/**
 * Runs after the SAME webhook fulfillment that online orders use. Safe to run twice:
 * the check-in only touches tickets still "issued", and the sale row is insert-or-ignore.
 * The door_sales table is new; if it has not been created yet this logs and moves on.
 */
export async function afterDoorFulfillment(input: { orderId: string; staffEmail: string }): Promise<void> {
  const prisma = getPrisma()
  await prisma.ticket.updateMany({
    where: { orderId: input.orderId, status: 'issued' },
    data: { status: 'checked_in', checkedInAt: new Date(), checkedInBy: input.staffEmail },
  })
  try {
    await prisma.$executeRaw(Prisma.sql`
      INSERT INTO door_sales (order_id, staff_email) VALUES (${input.orderId}, ${input.staffEmail})
      ON CONFLICT (order_id) DO NOTHING`)
  } catch (error) {
    console.error(JSON.stringify({ level: 'error', msg: 'door_sales_insert_failed', error: error instanceof Error ? error.message.slice(0, 200) : 'unknown' }))
  }
}
