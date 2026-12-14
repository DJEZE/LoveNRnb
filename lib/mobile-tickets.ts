import { Prisma } from '@prisma/client'
import { getPrisma } from '@/lib/tickets/db'
import { listOwnedTicketsByIds, type OwnedTicket } from '@/lib/tickets/owned-by-ids'

export type MobileTicket = OwnedTicket & { quantity: number; position: number }

export type TicketLookupStats = {
  verifiedEmails: number
  byOwnerEmail: number
  byOrderEmail: number
  byClerkUser: number
  total: number
}

const clean = (email: string) => email.trim().toLowerCase()

/**
 * Tickets for a signed-in account. A ticket belongs to the account when ANY of these hold
 * (emails compared as lower(trim(email)) against every verified Clerk email):
 *  1. the ticket's current owner email matches (this is the lookup the website uses, made trim-safe)
 *  2. the order's buyer email matches and the ticket was never transferred away from that email
 *  3. the order is already linked to the Clerk user id and the ticket was never transferred away
 * Tickets that were transferred to someone else are not shown to the original buyer.
 */
export async function findTicketIds(clerkUserId: string, emails: string[]): Promise<{ ids: string[]; stats: TicketLookupStats }> {
  const list = [...new Set(emails.map(clean).filter(Boolean))]
  const prisma = getPrisma()
  const rows = await prisma.$queryRaw<{ id: string; rule: string }[]>(Prisma.sql`
    SELECT t.id,
      CASE
        WHEN lower(btrim(t.owner_email)) = ANY(${list}::text[]) THEN 'owner'
        WHEN lower(btrim(o.email)) = ANY(${list}::text[]) THEN 'order'
        ELSE 'clerk'
      END AS rule
    FROM tickets t
    JOIN orders o ON o.id = t.order_id
    WHERE t.status IN ('issued', 'checked_in')
      AND (
        lower(btrim(t.owner_email)) = ANY(${list}::text[])
        OR (lower(btrim(o.email)) = ANY(${list}::text[]) AND lower(btrim(t.owner_email)) = lower(btrim(o.email)))
        OR (o.clerk_user_id = ${clerkUserId} AND lower(btrim(t.owner_email)) = lower(btrim(o.email)))
      )
    ORDER BY t.issued_at DESC
    LIMIT 200
  `)
  const stats: TicketLookupStats = {
    verifiedEmails: list.length,
    byOwnerEmail: rows.filter((r) => r.rule === 'owner').length,
    byOrderEmail: rows.filter((r) => r.rule === 'order').length,
    byClerkUser: rows.filter((r) => r.rule === 'clerk').length,
    total: rows.length,
  }
  return { ids: rows.map((r) => r.id), stats }
}

export async function ticketsForAccount(clerkUserId: string, emails: string[]) {
  const { ids, stats } = await findTicketIds(clerkUserId, emails)
  const tickets = await listOwnedTicketsByIds(ids)
  // Quantity: how many tickets of this type the same order issued.
  const counts = new Map<string, number>()
  const seen = new Map<string, number>()
  for (const t of tickets) counts.set(`${t.orderPublicNumber}|${t.ticketTypeName}`, (counts.get(`${t.orderPublicNumber}|${t.ticketTypeName}`) ?? 0) + 1)
  const out: MobileTicket[] = tickets.map((t) => {
    const key = `${t.orderPublicNumber}|${t.ticketTypeName}`
    const position = (seen.get(key) ?? 0) + 1
    seen.set(key, position)
    return { ...t, quantity: counts.get(key) ?? 1, position }
  })
  return { tickets: out, stats }
}
