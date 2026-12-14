import { currentUser } from '@clerk/nextjs/server'
import { getPrisma } from '@/lib/tickets/db'

export type StaffRole = 'admin' | 'door_staff' | 'fan'

/** Pure rule: the role stored on an active AdminUser decides. Anything else is a fan. */
export function roleFromAdminUser(user: { role: string; isActive: boolean } | null | undefined): StaffRole {
  if (!user || !user.isActive) return 'fan'
  if (user.role === 'door_staff') return 'door_staff'
  return 'admin'
}

export type StaffIdentity = { role: StaffRole; email: string | null; adminUserId: string | null }

/** Matches the signed-in Clerk user's VERIFIED emails against AdminUser. Never trusts the request body. */
export async function staffForClerkUser(): Promise<StaffIdentity & { signedIn: boolean }> {
  let user
  try {
    user = await currentUser()
  } catch {
    user = null
  }
  if (!user) return { signedIn: false, role: 'fan', email: null, adminUserId: null }
  const emails = user.emailAddresses
    .filter((a) => a.verification?.status === 'verified')
    .map((a) => a.emailAddress.trim().toLowerCase())
    .filter(Boolean)
  if (emails.length === 0) return { signedIn: true, role: 'fan', email: null, adminUserId: null }
  const rows = await getPrisma().adminUser.findMany({
    where: { email: { in: emails }, isActive: true },
  })
  // An admin row wins over a door_staff row if someone has both.
  const admin = rows.find((r) => roleFromAdminUser(r) === 'admin')
  const door = rows.find((r) => roleFromAdminUser(r) === 'door_staff')
  const row = admin ?? door
  if (!row) return { signedIn: true, role: 'fan', email: emails[0], adminUserId: null }
  return { signedIn: true, role: roleFromAdminUser(row), email: row.email, adminUserId: row.id }
}

export type StaffGuard =
  | { ok: true; staff: StaffIdentity }
  | { ok: false; status: 401 | 403; error: string }

/** Server-side check used by every staff endpoint. */
export async function requireStaff(allowed: StaffRole[]): Promise<StaffGuard> {
  const found = await staffForClerkUser()
  if (!found.signedIn) return { ok: false, status: 401, error: 'Not logged in' }
  if (!allowed.includes(found.role)) return { ok: false, status: 403, error: 'Staff only' }
  return { ok: true, staff: { role: found.role, email: found.email, adminUserId: found.adminUserId } }
}
