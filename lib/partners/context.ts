import { headers } from 'next/headers'
import { notFound, redirect } from 'next/navigation'
import { currentPartner, logPartnerAccess, type PartnerSession } from './access'
import { chooseVenue } from './access'
import { loadProfiles } from './store'
import { venueProfile } from './metrics'

export type PartnerContext = {
  session: PartnerSession
  venue: NonNullable<Awaited<ReturnType<typeof venueProfile>>>
  venues: { id: string; name: string }[]
}

/** Every partner page starts here. Signed out → sign in. Signed in without venue access → no-access page. */
export async function partnerContext(requestedVenue: string | undefined, path: string): Promise<PartnerContext | { denied: true }> {
  const session = await currentPartner()
  if (!session) {
    let signedIn = false
    try {
      const { auth } = await import('@clerk/nextjs/server')
      signedIn = !!(await auth()).userId
    } catch { /* treat as signed out */ }
    if (!signedIn) {
      const h = await headers()
      redirect(`/sign-in?redirect_url=${encodeURIComponent(h.get('x-pathname') ?? '/partner')}`)
    }
    return { denied: true }
  }
  const venueId = chooseVenue(session.venueIds, requestedVenue)
  if (!venueId) notFound()
  const venue = await venueProfile(venueId)
  if (!venue) notFound()
  const profiles = await loadProfiles(session.venueIds)
  await logPartnerAccess(session, venueId, path)
  return {
    session,
    venue,
    venues: session.venueIds.map((id) => ({ id, name: profiles.find((p) => p.venueId === id)?.displayName ?? (id === venueId ? venue.name : 'Venue') })),
  }
}

export function withVenue(href: string, venueId: string, multi: boolean): string {
  if (!multi) return href
  return `${href}${href.includes('?') ? '&' : '?'}venue=${encodeURIComponent(venueId)}`
}
