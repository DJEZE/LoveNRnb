import { getPrisma } from './db'
import { loadPublicKeys, verifyTicketToken } from './qr'

export type EntryDecision =
  | { ok: true; ticketId: string; eventId: string; tokenVersion: number }
  | { ok: false; reason: 'malformed' | 'unknown_key' | 'bad_signature' | 'not_found' }
  | { ok: false; reason: 'version_mismatch' | 'void' | 'refunded' | 'transferred' | 'checked_in'; ticketId: string }

/** Signature first, then the live ticket row. A voided or refunded ticket fails. */
export async function decideEntry(token: string): Promise<EntryDecision> {
  const verified = verifyTicketToken(token, loadPublicKeys())
  if (!verified.ok) return verified
  const ticket = await getPrisma().ticket.findUnique({ where: { id: verified.payload.tid } })
  if (!ticket || ticket.eventId !== verified.payload.eid) return { ok: false, reason: 'not_found' }
  if (ticket.tokenVersion !== verified.payload.v) {
    const moved = await getPrisma().ticketTransfer.findFirst({
      where: {
        ticketId: ticket.id,
        status: 'accepted',
        previousTokenVersion: verified.payload.v,
      },
      select: { id: true },
    })
    if (moved) return { ok: false, reason: 'transferred', ticketId: ticket.id }
    return { ok: false, reason: 'version_mismatch', ticketId: ticket.id }
  }
  if (ticket.status === 'void') return { ok: false, reason: 'void', ticketId: ticket.id }
  if (ticket.status === 'refunded') return { ok: false, reason: 'refunded', ticketId: ticket.id }
  if (ticket.status === 'transferred') return { ok: false, reason: 'transferred', ticketId: ticket.id }
  if (ticket.status === 'checked_in') return { ok: false, reason: 'checked_in', ticketId: ticket.id }
  return {
    ok: true,
    ticketId: ticket.id,
    eventId: ticket.eventId,
    tokenVersion: ticket.tokenVersion,
  }
}

/** One check-in wins. A second scan of the same issued ticket updates zero rows. */
export async function markCheckedIn(input: {
  ticketId: string
  tokenVersion: number
  checkedInBy: string | null
}): Promise<boolean> {
  const updated = await getPrisma().ticket.updateMany({
    where: {
      id: input.ticketId,
      tokenVersion: input.tokenVersion,
      status: 'issued',
    },
    data: {
      status: 'checked_in',
      checkedInAt: new Date(),
      checkedInBy: input.checkedInBy,
    },
  })
  return updated.count === 1
}
