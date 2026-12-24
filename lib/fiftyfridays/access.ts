import { cookies } from 'next/headers'
import { Prisma } from '@prisma/client'
import { SESSION_COOKIE, verifySession } from '@/lib/admin/auth'
import { getPrisma } from '@/lib/tickets/db'
import { FF } from './config'

export type Role = 'owner' | 'admin' | 'lead' | 'promoter' | 'door' | 'venue'
export type Capability = 'overview' | 'manage' | 'bookings' | 'contacts' | 'sections' | 'promoters' | 'guestlist' | 'own' | 'door' | 'finance' | 'members'

const ALL: Capability[] = ['overview', 'manage', 'bookings', 'contacts', 'sections', 'promoters', 'guestlist', 'door', 'finance', 'members']
/** What each role may do. Anything not listed is refused by every page, action and API. */
export const CAPABILITIES: Record<Role, readonly Capability[]> = {
  owner: ALL,
  admin: ALL,
  lead: ['bookings', 'sections', 'promoters', 'guestlist'],
  promoter: ['own', 'guestlist'],
  door: ['door'],
  venue: ['sections', 'bookings'],
}
export type Viewer = { role: Role; email: string; name: string; promoterId: string | null }
export const can = (v: Viewer, c: Capability) => CAPABILITIES[v.role].includes(c)

export type MemberRow = { id: string; role: Exclude<Role, 'owner'>; email: string; name: string; clerk_user_id: string | null; promoter_id: string | null; active: boolean }
const RANK: Role[] = ['owner', 'admin', 'lead', 'venue', 'door', 'promoter']

/** Active rows bound to this Clerk user, or unclaimed rows naming one of their VERIFIED emails. Highest role wins. */
export function pickMember(rows: MemberRow[], who: { userId: string; emails: string[] }): MemberRow | null {
  const emails = who.emails.map((e) => e.trim().toLowerCase())
  return rows.filter((r) => r.active && (r.clerk_user_id ? r.clerk_user_id === who.userId : emails.includes(r.email)))
    .sort((a, b) => RANK.indexOf(a.role) - RANK.indexOf(b.role))[0] ?? null
}

export async function memberFor(who: { userId: string; emails: string[] }): Promise<Viewer | null> {
  const emails = who.emails.map((e) => e.trim().toLowerCase())
  const rows = await getPrisma().$queryRaw<MemberRow[]>(Prisma.sql`
    SELECT * FROM experience_members WHERE experience_id = ${FF.id} AND active AND (clerk_user_id = ${who.userId} OR (clerk_user_id IS NULL AND email IN (${Prisma.join(emails.length ? emails : [''])})))`)
  const m = pickMember(rows, who)
  if (!m) return null
  if (!m.clerk_user_id) await getPrisma().$executeRaw(Prisma.sql`UPDATE experience_members SET clerk_user_id = ${who.userId} WHERE id = ${m.id} AND clerk_user_id IS NULL`)
  return { role: m.role, email: m.email, name: m.name, promoterId: m.promoter_id }
}

/** The company admin login (owner), or a FIFTY FRIDAYS team member signed in with Clerk. Anyone else: null. */
export async function currentViewer(): Promise<Viewer | null> {
  const admin = await verifySession((await cookies()).get(SESSION_COOKIE)?.value ?? '')
  if (admin) return { role: 'owner', email: admin.email, name: admin.email, promoterId: null }
  try {
    const { currentUser } = await import('@clerk/nextjs/server')
    const user = await currentUser()
    if (!user) return null
    return await memberFor({ userId: user.id, emails: user.emailAddresses.filter((e) => e.verification?.status === 'verified').map((e) => e.emailAddress) })
  } catch {
    return null
  }
}

export class Forbidden extends Error {}
export async function requireCapability(...caps: Capability[]): Promise<Viewer> {
  const v = await currentViewer()
  if (!v || !caps.some((c) => can(v, c))) throw new Forbidden('You do not have access to that.')
  return v
}
