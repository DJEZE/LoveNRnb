import { NextResponse } from 'next/server'
import { buildSections } from '@/lib/mobile-sheet'
import { displayHosts, HOST_CONTACT_EMAIL, hostedByLabel, hostNames, POWERED_BY } from '@/lib/hosts/label'
import { getPublicEventBySlug } from '@/lib/tickets/catalog'
import { eventAboutText, eventHidesAddress, eventTagline, formatEventSchedule, publicAddress } from '@/lib/tickets/event-display'
import { eventHeroImages } from '@/lib/tickets/event-images'
import { absoluteUrl } from '@/lib/mobile-url'
import { buyOffer, publicFromCents } from '@/lib/tickets/offer'
import { getCachedSpotifySong } from '@/lib/spotify-cache'
import { withSpotifyFallback } from '@/lib/spotify'


export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export async function GET(_req: Request, { params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params
  const event = await getPublicEventBySlug(slug)
  if (!event) return NextResponse.json({ error: 'Event not found' }, { status: 404 })
  const { sections } = buildSections(event)
  const hosts = displayHosts(event.hosts, event.brand)
  const offer = buyOffer({ salesMode: event.salesMode, tiers: event.tiers, fromCents: publicFromCents(event.tiers) })
  const spotify = await withSpotifyFallback(event.spotifyTrackUrl, (url) => getCachedSpotifySong(url)).catch(() => null)
  return NextResponse.json({
    eventId: event.id,
    slug: event.slug,
    name: event.name,
    startsAt: event.startsAt,
    venue: event.venue,
    details: {
      tagline: eventTagline(event.description),
      description: event.description.trim(),
      about: eventAboutText(event.longDescription),
      agePolicy: event.agePolicy,
      doorsAt: event.doorsAt,
      doorsLabel: event.doorsAt !== event.startsAt ? event.doorsLabel : null,
      schedule: formatEventSchedule(event.startsAt, event.endsAt),
      address: publicAddress(event.venue, { hideAddress: eventHidesAddress(event) }),
      images: eventHeroImages(event.heroImageUrl, event.extraImages).map((u) => absoluteUrl(u)).filter((u): u is string => !!u),
      lineup: event.lineup.map((p) => ({ id: p.id, name: p.name, role: p.role, photoUrl: absoluteUrl(p.photoUrl) })),
      salesMode: event.salesMode,
      endsAt: event.endsAt,
      timeZone: event.venue.timezone,
      // The app shows host.name as "Hosted by". Same source as the website (event host links).
      host: { name: hostNames(hosts) ?? '', email: HOST_CONTACT_EMAIL, verified: !!hosts.primary },
      hosts: { primary: hosts.primary, cohosts: hosts.cohosts, label: hostedByLabel(hosts) },
      poweredBy: POWERED_BY,
      spotify: spotify ? { title: spotify.title, artist: spotify.artist ?? null, artUrl: absoluteUrl(spotify.artUrl), openUrl: spotify.openUrl } : null,
      buy: { label: offer.label, enabled: offer.enabled },
    },
    sections,
  }, { headers: { 'Cache-Control': 'no-store' } })
}
