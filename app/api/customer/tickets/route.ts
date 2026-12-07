import { NextResponse } from 'next/server'
import { linkVerifiedOrders, viewerForClerkUser } from '@/lib/accounts/sync'
import { readClerkProfile } from '@/lib/accounts/session'
import { listOwnedTickets } from '@/lib/tickets/owned-tickets'

export const runtime = 'nodejs'

/** Order numbers are ignored. Tickets are returned only for the verified owner email. */
export async function GET() {
  const profile = await readClerkProfile()
  if (!profile) return NextResponse.json({ error: 'Not logged in' }, { status: 401 })
  if (!profile.primaryEmailVerified || !profile.primaryEmail) {
    return NextResponse.json({ tickets: [] })
  }
  const viewer = await viewerForClerkUser(profile.clerkUserId)
  if (viewer.deleted) return NextResponse.json({ error: 'Not logged in' }, { status: 401 })
  if (viewer.customerId) {
    await linkVerifiedOrders(viewer.customerId, profile.clerkUserId, profile.primaryEmail)
  }
  const tickets = await listOwnedTickets(profile.primaryEmail)
  return NextResponse.json({ tickets })
}
