import { entryLabels, withEntryLabel } from './type-scan-window'
import { displayHosts, hostedByLabel } from '@/lib/hosts/label'
import { loadEventHosts } from '@/lib/hosts/store'
import { ConfigError, siteOrigin } from './config'
import { getPrisma } from './db'
import { emailsMatch } from './access-code'
import { loadSigningKeys, signTicketToken } from './qr'
import { applePassConfigured } from './apple-pass'

export type OwnedTicket = {
  id: string
  orderPublicNumber: string
  eventName: string
  eventDate: string | null
  ticketTypeName: string
  admits: number
  checkedIn: boolean
  signedToken: string | null
  applePassUrl: string | null
  pendingTransfer: boolean
  /** "Hosted by …", or null when the event has no host. */
  hostedBy: string | null
  venueLabel: string | null
}

/** A pass is shown only to the current owner, never from an order number. */
export function mayShowPass(viewerEmail: string | null | undefined, ownerEmail: string): boolean {
  return emailsMatch(viewerEmail, ownerEmail)
}

export async function listOwnedTickets(email: string, now = new Date()): Promise<OwnedTicket[]> {
  const prisma = getPrisma()
  const tickets = await prisma.ticket.findMany({
    where: {
      ownerEmail: { equals: email, mode: 'insensitive' },
      status: { in: ['issued', 'checked_in'] },
    },
    include: {
      event: { select: { name: true, brand: true, startsAt: true, venue: { select: { timezone: true, name: true, city: true, state: true } } } },
      order: { select: { publicNumber: true } },
      ticketType: { select: { name: true, admits: true } },
    },
    orderBy: { issuedAt: 'desc' },
    take: 100,
  })
  const pending = tickets.length === 0
    ? []
    : await prisma.ticketTransfer.findMany({
      where: {
        ticketId: { in: tickets.map((ticket) => ticket.id) },
        status: 'pending',
        expiresAt: { gt: now },
      },
      select: { ticketId: true },
    })
  const pendingIds = new Set(pending.map((row) => row.ticketId))
  let sign: ((ticketId: string, eventId: string, version: number) => string | null) = () => null
  try {
    const keys = loadSigningKeys()
    sign = (ticketId, eventId, version) => {
      try {
        return signTicketToken({ tid: ticketId, eid: eventId, v: version, kid: keys.kid }, keys)
      } catch {
        return null
      }
    }
  } catch (error) {
    if (!(error instanceof ConfigError)) throw error
  }
  const appleEnabled = applePassConfigured()
  const origin = siteOrigin()
  // "Valid until 10:30 PM" on ticket types with their own entry window.
  const labels = await entryLabels(prisma, tickets.map((ticket) => ({ ticketTypeId: ticket.ticketTypeId, timeZone: ticket.event.venue?.timezone })))
  const hosts = await loadEventHosts([...new Set(tickets.map((ticket) => ticket.eventId))])
  return tickets.map((ticket) => {
    const signedToken = sign(ticket.id, ticket.eventId, ticket.tokenVersion)
    const applePassUrl = signedToken && appleEnabled && ticket.status === 'issued'
      ? `${origin}/api/tickets/apple-pass/${encodeURIComponent(signedToken)}`
      : null
    return {
      id: ticket.id,
      orderPublicNumber: ticket.order.publicNumber,
      eventName: ticket.event.name,
      eventDate: ticket.event.startsAt?.toISOString() ?? null,
      ticketTypeName: withEntryLabel(ticket.ticketType.name, labels.get(ticket.ticketTypeId)),
      admits: ticket.ticketType.admits,
      checkedIn: ticket.status === 'checked_in',
      signedToken,
      applePassUrl,
      pendingTransfer: pendingIds.has(ticket.id),
      hostedBy: hostedByLabel(displayHosts(hosts.get(ticket.eventId), ticket.event.brand)),
      venueLabel: ticket.event.venue ? `${ticket.event.venue.name} — ${ticket.event.venue.city}, ${ticket.event.venue.state}` : null,
    }
  })
}
