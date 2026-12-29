import { auth, currentUser } from '@clerk/nextjs/server'
import { headers } from 'next/headers'
import { NextResponse } from 'next/server'
import { getPrisma } from '@/lib/tickets/db'

export type StaffRole = 'admin' | 'door_staff' | 'fan'

/** Pure rule: the role stored on an active AdminUser decides. Anything else is a fan. */
export function roleFromAdminUser(user: { role: string; isActive: boolean } | null | undefined): StaffRole {
  if (!user || !user.isActive) return 'fan'
  if (user.role === 'door_staff') return 'door_staff'
  return 'admin'
}

export type StaffIdentity = {
  role: StaffRole
  email: string | null
  adminUserId: string | null
  /** The one event a door_staff user may work. Null for door staff means none; admins don't need it. */
  assignedEventId: string | null
}

/** Admins may use any event. Door staff only the single event they are assigned to, and nothing until assigned. */
export function canWorkEvent(staff: Pick<StaffIdentity, 'role' | 'assignedEventId'>, eventId: string | null | undefined): boolean {
  if (staff.role === 'admin') return true
  return staff.role === 'door_staff' && !!eventId && eventId === staff.assignedEventId
}

export const NOT_YOUR_EVENT = 'You are not assigned to this event.'

/** Null when allowed. Otherwise the 403 every door and terminal endpoint sends back. */
export function eventDenied(staff: Pick<StaffIdentity, 'role' | 'assignedEventId'>, eventId: string | null | undefined): NextResponse | null {
  return canWorkEvent(staff, eventId) ? null : NextResponse.json({ error: NOT_YOUR_EVENT }, { status: 403 })
}

/** Clerk or the database didn't answer, so nobody knows this person's role. Never the same thing as "fan". */
export class StaffLookupError extends Error {}
export const STAFF_LOOKUP_FAILED = 'Could not check your account right now. Try again.'

const EMAILS_TTL_MS = 60_000
const EMAILS_MAX = 500
const emailCache = new Map<string, { emails: string[]; at: number }>()
const emailLookups = new Map<string, Promise<string[]>>()

/**
 * Verified emails for a signed-in Clerk user, kept for a minute so a burst of scans is one call to Clerk.
 * Only emails are kept. The AdminUser row is read on every request, so removing staff works right away.
 */
async function verifiedEmails(userId: string): Promise<string[]> {
  const hit = emailCache.get(userId)
  if (hit && Date.now() - hit.at < EMAILS_TTL_MS) return hit.emails
  const running = emailLookups.get(userId)
  if (running) return running
  const lookup = (async () => {
    const user = await currentUser()
    if (!user) throw new Error('Clerk returned no user')
    const emails = user.emailAddresses
      .filter((a) => a.verification?.status === 'verified')
      .map((a) => a.emailAddress.trim().toLowerCase())
      .filter(Boolean)
    // Someone still verifying their email shouldn't wait a minute for it to count.
    if (emails.length > 0) {
      if (emailCache.size >= EMAILS_MAX) emailCache.clear()
      emailCache.set(userId, { emails, at: Date.now() })
    }
    return emails
  })().finally(() => emailLookups.delete(userId))
  emailLookups.set(userId, lookup)
  return lookup
}

async function sentBearerToken(): Promise<boolean> {
  try {
    return /^Bearer\s+\S+/i.test((await headers()).get('authorization') ?? '')
  } catch {
    return true
  }
}

function lookupFailed(step: string, error: unknown): StaffLookupError {
  console.error(`[staff-role] ${step}`, error instanceof Error ? error.message : error)
  return new StaffLookupError(STAFF_LOOKUP_FAILED)
}

/** Checked on the server without calling Clerk. Null means signed out, or a token that didn't pass. */
async function signedInUserId(): Promise<string | null> {
  try {
    return (await auth()).userId
  } catch (error) {
    // Clerk only runs for requests that carry a token (see middleware.ts), so with no token this is just signed out.
    if (!await sentBearerToken()) return null
    throw lookupFailed('auth', error)
  }
}

/**
 * Matches the signed-in Clerk user's VERIFIED emails against AdminUser. Never trusts the request body.
 * Throws StaffLookupError when Clerk or the database fails, so a hiccup is never reported as "fan".
 */
export async function staffForClerkUser(): Promise<StaffIdentity & { signedIn: boolean }> {
  const userId = await signedInUserId()
  if (!userId) return { signedIn: false, role: 'fan', email: null, adminUserId: null, assignedEventId: null }
  const emails = await verifiedEmails(userId).catch((error) => { throw lookupFailed('emails', error) })
  if (emails.length === 0) return { signedIn: true, role: 'fan', email: null, adminUserId: null, assignedEventId: null }
  const rows = await getPrisma().adminUser.findMany({
    where: { email: { in: emails }, isActive: true },
    // Two door staff emails on one login still means one event: the latest assignment.
    orderBy: { updatedAt: 'desc' },
  }).catch((error) => { throw lookupFailed('database', error) })
  // An admin row wins over a door_staff row if someone has both.
  const admin = rows.find((r) => roleFromAdminUser(r) === 'admin')
  const door = rows.find((r) => roleFromAdminUser(r) === 'door_staff')
  const row = admin ?? door
  if (!row) return { signedIn: true, role: 'fan', email: emails[0], adminUserId: null, assignedEventId: null }
  const role = roleFromAdminUser(row)
  return { signedIn: true, role, email: row.email, adminUserId: row.id, assignedEventId: role === 'door_staff' ? row.eventId : null }
}

export type StaffGuard =
  | { ok: true; staff: StaffIdentity }
  | { ok: false; status: 401 | 403 | 503; error: string }

/** Server-side check used by every staff endpoint. */
export async function requireStaff(allowed: StaffRole[]): Promise<StaffGuard> {
  let found
  try {
    found = await staffForClerkUser()
  } catch (error) {
    if (error instanceof StaffLookupError) return { ok: false, status: 503, error: error.message }
    throw error
  }
  if (!found.signedIn) return { ok: false, status: 401, error: 'Not logged in' }
  if (!allowed.includes(found.role)) return { ok: false, status: 403, error: 'Staff only' }
  return { ok: true, staff: { role: found.role, email: found.email, adminUserId: found.adminUserId, assignedEventId: found.assignedEventId } }
}
