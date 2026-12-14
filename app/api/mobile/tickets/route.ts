import { currentUser } from '@clerk/nextjs/server'
import { NextResponse } from 'next/server'
import { readClerkProfile } from '@/lib/accounts/session'
import { linkVerifiedOrders, upsertClerkUser, viewerForClerkUser } from '@/lib/accounts/sync'
import { listOwnedTickets } from '@/lib/tickets/owned-tickets'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

/**
 * Same as /api/customer/tickets, but across every VERIFIED email on the Clerk account (case-insensitive),
 * not only the primary one. Guest orders for each verified email are linked to the account
 * (additive update of clerkUserId/customerId only, as the website does).
 */
export async function GET() {
  const profile = await readClerkProfile()
  if (!profile) return NextResponse.json({ error: 'Not logged in' }, { status: 401 })
  const viewer = await viewerForClerkUser(profile.clerkUserId)
  if (viewer.deleted) return NextResponse.json({ error: 'Not logged in' }, { status: 401 })

  const user = await currentUser().catch(() => null)
  const verified = new Map<string, string>()
  for (const address of user?.emailAddresses ?? []) {
    if (address.verification?.status !== 'verified') continue
    const email = address.emailAddress.trim()
    if (email) verified.set(email.toLowerCase(), email)
  }
  if (profile.primaryEmailVerified && profile.primaryEmail) {
    verified.set(profile.primaryEmail.trim().toLowerCase(), profile.primaryEmail.trim())
  }
  if (verified.size === 0) return NextResponse.json({ tickets: [] })

  const customerId = viewer.customerId ?? await upsertClerkUser(profile).catch(() => null)
  const merged = new Map<string, Awaited<ReturnType<typeof listOwnedTickets>>[number]>()
  for (const email of verified.values()) {
    if (customerId) await linkVerifiedOrders(customerId, profile.clerkUserId, email).catch(() => 0)
    for (const ticket of await listOwnedTickets(email)) merged.set(ticket.id, ticket)
  }
  return NextResponse.json({ tickets: [...merged.values()] })
}
