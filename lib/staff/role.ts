import { currentUser } from '@clerk/nextjs/server'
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

/** Matches the signed-in Clerk user's VERIFIED emails against AdminUser. Never trusts the request body. */
export async function staffForClerkUser(): Promise<StaffIdentity & { signedIn: boolean }> {
  let user
  try {
    user = await currentUser()
  } catch {
    user = null
  }
  if (!user) return { signedIn: false, role: 'fan', email: null, adminUserId: null, assignedEventId: null }
  const emails = user.emailAddresses
    .filter((a) => a.verification?.status === 'verified')
    .map((a) => a.emailAddress.trim().toLowerCase())
    .filter(Boolean)
  if (emails.length === 0) return { signedIn: true, role: 'fan', email: null, adminUserId: null, assignedEventId: null }
  const rows = await getPrisma().adminUser.findMany({
    where: { email: { in: emails }, isActive: true },
    // Two door staff emails on one login still means one event: the latest assignment.
    orderBy: { updatedAt: 'desc' },
  })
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
  | { ok: false; status: 401 | 403; error: string }

/** Server-side check used by every staff endpoint. */
export async function requireStaff(allowed: StaffRole[]): Promise<StaffGuard> {
  const found = await staffForClerkUser()
  if (!found.signedIn) return { ok: false, status: 401, error: 'Not logged in' }
  if (!allowed.includes(found.role)) return { ok: false, status: 403, error: 'Staff only' }
  return { ok: true, staff: { role: found.role, email: found.email, adminUserId: found.adminUserId, assignedEventId: found.assignedEventId } }
}
