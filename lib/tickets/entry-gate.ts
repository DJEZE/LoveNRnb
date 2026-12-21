import { getPrisma } from './db'
import {
  checkTypeScanWindow, formatClock, loadTypeScanRules, logScanAttempt, logScanOverride, windowLabel,
} from './type-scan-window'

export type TypeGateResult =
  | { ok: true; afterCheckIn: () => Promise<void> }
  | {
      ok: false
      reason: 'entry_expired' | 'entry_not_open' | 'override_reason_required'
      message: string
      ticketType: string
      window: string
      scanTime: string
      canOverride: boolean
    }

/**
 * The ticket type's own scan window, checked on the server for every scan path (web scanner, admin check-in,
 * door mode, offline sync). Uses the server's clock, never the scanner's. A rejected scan never checks the
 * ticket in; it is logged as an attempt for the event analytics. An admin can let a ticket in outside the
 * window only if that ticket type allows it and they give a reason; the override is logged after check-in.
 */
export async function typeWindowGate(input: {
  ticketId: string
  scannedBy: string | null
  isAdmin: boolean
  override?: boolean
  reason?: string | null
  now?: Date
}): Promise<TypeGateResult> {
  const now = input.now ?? new Date()
  const prisma = getPrisma()
  const ticket = await prisma.ticket.findUnique({
    where: { id: input.ticketId },
    select: {
      id: true, eventId: true, ticketTypeId: true,
      ticketType: { select: { name: true } },
      event: { select: { venue: { select: { timezone: true } } } },
    },
  })
  if (!ticket) return { ok: true, afterCheckIn: async () => {} }
  const rule = (await loadTypeScanRules(prisma, [ticket.ticketTypeId])).get(ticket.ticketTypeId) ?? null
  const timeZone = ticket.event.venue?.timezone || 'America/Chicago'
  const check = checkTypeScanWindow(rule, now, timeZone)
  if (check.ok) return { ok: true, afterCheckIn: async () => {} }

  const canOverride = input.isAdmin && rule?.overrideAllowed === true
  const details = {
    ticketType: ticket.ticketType.name,
    window: rule ? windowLabel(rule, timeZone) : '',
    scanTime: formatClock(now, timeZone),
    canOverride,
  }
  if (input.override && canOverride) {
    const reason = input.reason?.trim() ?? ''
    if (!reason) return { ok: false, reason: 'override_reason_required', message: 'Enter a reason to let this ticket in.', ...details }
    return {
      ok: true,
      afterCheckIn: async () => {
        try {
          await logScanOverride(prisma, {
            ticketId: ticket.id, ticketTypeId: ticket.ticketTypeId, eventId: ticket.eventId,
            adminEmail: input.scannedBy ?? 'admin', reason,
          })
        } catch (error) {
          console.error(JSON.stringify({ level: 'error', msg: 'scan_override_log_failed', error: error instanceof Error ? error.message.slice(0, 120) : 'unknown' }))
        }
      },
    }
  }
  await logScanAttempt(prisma, {
    ticketId: ticket.id, ticketTypeId: ticket.ticketTypeId, eventId: ticket.eventId,
    outcome: check.reason === 'entry_expired' ? 'expired' : 'not_open', scannedBy: input.scannedBy,
  })
  return { ok: false, reason: check.reason, message: check.message, ...details }
}
