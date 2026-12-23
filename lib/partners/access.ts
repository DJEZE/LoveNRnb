import crypto from 'node:crypto'
import { Prisma } from '@prisma/client'
import { getPrisma } from '@/lib/tickets/db'

/**
 * Venue partner access. Deny by default: a signed-in Clerk user sees a venue only when an ACTIVE partner
 * row for that venue is bound to their Clerk user id, or (first sign-in) names one of their VERIFIED emails.
 * Event access is decided by events.venue_id, never by names, brands or series text.
 */

export type PartnerRow = {
  id: string
  venueId: string
  email: string
  clerkUserId: string | null
  active: boolean
}

export type PartnerIdentity = { clerkUserId: string; verifiedEmails: string[] }

export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase()
}

/** Rows this person may use. A row bound to a different Clerk user never matches, even with the same email. */
export function matchPartnerRows(rows: PartnerRow[], who: PartnerIdentity): PartnerRow[] {
  const emails = new Set(who.verifiedEmails.map(normalizeEmail))
  return rows.filter((row) => {
    if (!row.active) return false
    if (row.clerkUserId) return row.clerkUserId === who.clerkUserId
    return emails.has(normalizeEmail(row.email))
  })
}

/** Picks the venue to show. A requested venue the person is not allowed is refused, not swapped. */
export function chooseVenue(allowed: string[], requested: string | null | undefined): string | null {
  if (allowed.length === 0) return null
  if (requested == null || requested === '') return allowed[0]
  return allowed.includes(requested) ? requested : null
}

export function eventAllowed(allowedVenueIds: string[], event: { venueId: string } | null | undefined): boolean {
  return !!event && allowedVenueIds.includes(event.venueId)
}

export type PartnerSession = {
  clerkUserId: string
  partnerUserIds: string[]
  venueIds: string[]
  email: string | null
  name: string | null
}

type ClerkLike = {
  id: string
  firstName?: string | null
  lastName?: string | null
  emailAddresses?: { emailAddress: string; verification?: { status?: string | null } | null }[]
}

async function loadRows(who: PartnerIdentity): Promise<PartnerRow[]> {
  const emails = who.verifiedEmails.map(normalizeEmail)
  try {
    const rows = await getPrisma().$queryRaw<{ id: string; venue_id: string; email: string; clerk_user_id: string | null; active: boolean; profile_active: boolean | null }[]>(Prisma.sql`
      SELECT u.id, u.venue_id, u.email, u.clerk_user_id, u.active, p.active AS profile_active
      FROM venue_partner_users u
      LEFT JOIN venue_partner_profiles p ON p.venue_id = u.venue_id
      WHERE u.clerk_user_id = ${who.clerkUserId}
         OR (u.clerk_user_id IS NULL AND u.email IN (${emails.length ? Prisma.join(emails) : Prisma.sql`NULL`}))`)
    // A venue whose partnership is switched off is closed to all of its users.
    return rows.map((r) => ({ id: r.id, venueId: r.venue_id, email: r.email, clerkUserId: r.clerk_user_id, active: r.active && r.profile_active !== false }))
  } catch {
    return []
  }
}

/** Resolves the partner behind a Clerk user. Null = not a venue partner (or the tables are not set up yet). */
export async function partnerFromClerkUser(user: ClerkLike | null | undefined): Promise<PartnerSession | null> {
  if (!user?.id) return null
  const verifiedEmails = (user.emailAddresses ?? [])
    .filter((e) => e.verification?.status === 'verified')
    .map((e) => e.emailAddress)
  const who = { clerkUserId: user.id, verifiedEmails }
  const matched = matchPartnerRows(await loadRows(who), who)
  if (matched.length === 0) return null
  const toBind = matched.filter((r) => !r.clerkUserId).map((r) => r.id)
  if (toBind.length) {
    await getPrisma().$executeRaw(Prisma.sql`
      UPDATE venue_partner_users SET clerk_user_id = ${user.id}
      WHERE id IN (${Prisma.join(toBind)}) AND clerk_user_id IS NULL`).catch(() => {})
  }
  const name = [user.firstName, user.lastName].filter(Boolean).join(' ') || null
  return {
    clerkUserId: user.id,
    partnerUserIds: matched.map((r) => r.id),
    venueIds: [...new Set(matched.map((r) => r.venueId))],
    email: verifiedEmails[0] ?? null,
    name,
  }
}

export async function currentPartner(): Promise<PartnerSession | null> {
  try {
    const { currentUser } = await import('@clerk/nextjs/server')
    return partnerFromClerkUser(await currentUser())
  } catch {
    return null
  }
}

export async function logPartnerAccess(session: PartnerSession, venueId: string, path: string): Promise<void> {
  try {
    await getPrisma().$executeRaw(Prisma.sql`
      INSERT INTO venue_partner_access_log (id, user_id, venue_id, path)
      VALUES (${crypto.randomUUID()}, ${session.partnerUserIds[0] ?? session.clerkUserId}, ${venueId}, ${path.slice(0, 300)})`)
  } catch {
    /* logging never blocks the dashboard */
  }
}

/** Server-side gate for one event: the event's venue must be one of the partner's venues. */
export async function partnerEvent(session: PartnerSession, eventId: string) {
  const event = await getPrisma().event.findUnique({
    where: { id: eventId },
    select: { id: true, venueId: true, isSample: true },
  })
  if (!event || event.isSample || !eventAllowed(session.venueIds, event)) return null
  return event
}

/** Headers for every partner response: never cached by a browser, CDN or shared proxy. */
export const PARTNER_NO_STORE = {
  'Cache-Control': 'private, no-store, max-age=0',
  Vary: 'Cookie, Authorization',
} as const
