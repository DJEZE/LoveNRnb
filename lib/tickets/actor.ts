import { readClerkProfile } from '@/lib/accounts/session'
import { readAccessSession } from './lookup'

export type TicketActor = { email: string; verified: true }

/** Clerk verified email, or a session created by the one-time email code. */
export async function readTicketActor(accessCookie: string | undefined): Promise<TicketActor | null> {
  const profile = await readClerkProfile()
  if (profile?.primaryEmailVerified && profile.primaryEmail) {
    return { email: profile.primaryEmail, verified: true }
  }
  const session = await readAccessSession(accessCookie)
  if (!session) return null
  return { email: session.email, verified: true }
}
