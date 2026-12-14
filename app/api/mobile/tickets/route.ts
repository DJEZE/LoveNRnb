import { currentUser } from '@clerk/nextjs/server'
import { headers } from 'next/headers'
import { NextResponse } from 'next/server'
import { readClerkProfile } from '@/lib/accounts/session'
import { linkVerifiedOrders, upsertClerkUser, viewerForClerkUser } from '@/lib/accounts/sync'
import { ticketsForAccount } from '@/lib/mobile-tickets'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const mask = (email: string) => email.replace(/^(.).*(@.*)$/, '$1***$2')

/**
 * Tickets for the signed-in app user. The Clerk session token (Authorization: Bearer) is verified by
 * middleware with the live Clerk secret; verified emails are read from Clerk, never from the request.
 * Every verified email is matched case-insensitively and trimmed against ticket owner and order emails,
 * and past guest orders are linked to the account (additive update only).
 */
export async function GET() {
  const profile = await readClerkProfile()
  if (!profile) {
    const hadAuthorizationHeader = (await headers()).has('authorization')
    console.info(JSON.stringify({ level: 'info', msg: 'mobile_tickets_unauthenticated', hadAuthorizationHeader }))
    return NextResponse.json({ error: 'Not logged in' }, { status: 401 })
  }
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

  let linked = 0
  const customerId = verified.size > 0 ? (viewer.customerId ?? await upsertClerkUser(profile).catch(() => null)) : null
  if (customerId) {
    for (const email of verified.values()) {
      linked += await linkVerifiedOrders(customerId, profile.clerkUserId, email).catch(() => 0)
    }
  }

  const { tickets, stats } = verified.size > 0
    ? await ticketsForAccount(profile.clerkUserId, [...verified.keys()])
    : { tickets: [], stats: { verifiedEmails: 0, byOwnerEmail: 0, byOrderEmail: 0, byClerkUser: 0, total: 0 } }
  console.info(JSON.stringify({
    level: 'info',
    msg: 'mobile_tickets_lookup',
    clerkUserId: profile.clerkUserId,
    emails: [...verified.values()].map(mask),
    ordersLinked: linked,
    ...stats,
  }))
  // The account's own verified emails are returned so the app can explain an empty list.
  return NextResponse.json({ tickets, emails: [...verified.values()] })
}
