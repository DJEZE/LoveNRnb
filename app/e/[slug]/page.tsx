/** @jsxRuntime automatic */
/** @jsxImportSource react */
import type { Metadata } from 'next'
import { cookies } from 'next/headers'
import { notFound } from 'next/navigation'
import { BadgeCheck } from 'lucide-react'
import { SESSION_COOKIE } from '@/lib/admin/auth'
import { Footer } from '@/components/Footer'
import { EventAbout } from '@/components/event/AboutBlock'
import { EventLineup } from '@/components/event/EventLineup'
import { EventSpotifySong } from '@/components/event/EventSpotifySong'
import { AddToCalendarButton } from '@/components/event/AddToCalendarButton'
import { EventActions } from '@/components/event/EventActions'
import { EventTopBar } from '@/components/event/EventTopBar'
import { TicketSheet } from '@/components/event/TicketSheet'
import { SampleBanner } from '@/components/tickets/SampleBanner'
import { ImageCarousel } from '@/components/tickets/ImageCarousel'
import { ConfigError } from '@/lib/tickets/config'
import type { PublicEvent } from '@/lib/tickets/catalog'
import { previewRequested, resolveEventView, type EventView } from '@/lib/tickets/preview'
import { eventHidesAddress, eventTagline, formatEventSchedule, publicAddress } from '@/lib/tickets/event-display'
import { buildEventIcs } from '@/lib/tickets/ics'
import { buyerFeeQuote } from '@/lib/tickets/buyer-fee'
import { ticketsInBundle } from '@/lib/tickets/bundle'
import { lowestAllIn } from '@/lib/tickets/money'
import { buyOffer } from '@/lib/tickets/offer'

export const dynamic = 'force-dynamic'

const HOST_NAME = 'LoveNRnB'
const HOST_EMAIL = 'info@lovenrnb.com'

export function eventPageMetadata(view: EventView | null): Metadata {
  if (!view) return { title: 'Event' }
  const { event, draftPreview } = view
  const description = eventTagline(event.description)
  const hideFromSearch = draftPreview || event.isSample
  return {
    title: event.name,
    description,
    robots: hideFromSearch ? { index: false, follow: false } : undefined,
    openGraph: draftPreview ? undefined : {
      title: event.name,
      description,
      images: event.heroImageUrl ? [event.heroImageUrl] : undefined,
    },
  }
}

export async function generateMetadata({
  params,
  searchParams,
}: {
  params: { slug: string }
  searchParams: { preview?: string | string[] }
}): Promise<Metadata> {
  try {
    const token = cookies().get(SESSION_COOKIE)?.value ?? ''
    const view = await resolveEventView({
      slug: params.slug,
      preview: previewRequested(searchParams.preview),
      sessionToken: token,
    })
    return eventPageMetadata(view)
  } catch {
    return { title: 'Event', robots: { index: false, follow: false } }
  }
}

export default async function EventPage({
  params,
  searchParams,
}: {
  params: { slug: string }
  searchParams: { canceled?: string; preview?: string | string[] }
}) {
  let view: EventView | null
  try {
    const token = cookies().get(SESSION_COOKIE)?.value ?? ''
    view = await resolveEventView({
      slug: params.slug,
      preview: previewRequested(searchParams.preview),
      sessionToken: token,
    })
  } catch (error) {
    if (error instanceof ConfigError) notFound()
    throw error
  }
  if (!view) notFound()
  return (
    <PublicEventPage
      event={view.event}
      draftPreview={view.draftPreview}
      canceled={searchParams.canceled === '1'}
    />
  )
}

export function PublicEventPage({
  event,
  draftPreview,
  canceled,
}: {
  event: PublicEvent
  draftPreview: boolean
  canceled: boolean
}) {
  const tagline = eventTagline(event.description)
  const shortDescription = event.description.trim()
  const schedule = formatEventSchedule(event.startsAt, event.endsAt, event.venue.timezone)
  const address = publicAddress(event.venue, { hideAddress: eventHidesAddress(event) })
  const images = [event.heroImageUrl, ...event.extraImages].filter((url): url is string => Boolean(url))
  const face = lowestAllIn(event.tiers)
  const priced = event.tiers.find((tier) => tier.visibility === 'public' && tier.onSale && tier.selectable > 0 && tier.priceCents === face?.allInCents)
  const fromCents = face ? buyerFeeQuote(face.allInCents, ticketsInBundle(priced ?? { admits: 1, bundleSize: 1 })).totalCents : null
  const offer = buyOffer({ salesMode: event.salesMode, tiers: event.tiers, fromCents })
  const publicTiers = event.tiers.filter((tier) => tier.visibility === 'public')
  const locationLine = address ?? event.venue.name
  const mapsQuery = address ?? `${event.venue.name}, ${event.venue.city}, ${event.venue.state}`
  const mapsUrl = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(mapsQuery)}`
  const embedUrl = address
    ? `https://maps.google.com/maps?q=${encodeURIComponent(address)}&z=15&output=embed`
    : null
  const site = process.env.NEXT_PUBLIC_SITE_URL
  let pageUrl: string | undefined
  if (site) {
    try {
      pageUrl = new URL(`/e/${event.slug}`, site).href
    } catch {
      pageUrl = undefined
    }
  }
  const ics = buildEventIcs({
    uid: `${event.id}@lovenrnb.com`,
    title: event.name,
    description: event.description,
    location: locationLine,
    startsAt: new Date(event.startsAt),
    endsAt: event.endsAt ? new Date(event.endsAt) : null,
    url: pageUrl,
  })
  const when = `${schedule.date} · ${schedule.time}`
  const aboutMeta = `${schedule.date} | ${event.venue.city || event.venue.name}`
  const poster = images[0] ?? null

  return (
    <div className="min-h-screen bg-black text-white">
      {draftPreview ? (
        <div role="status" className="sticky top-0 z-[60] flex h-9 items-center justify-center bg-amber-400 px-3 text-center font-body text-[11px] font-semibold uppercase tracking-[0.14em] text-black">
          Draft preview: not public yet
        </div>
      ) : null}
      {event.isSample ? <SampleBanner /> : null}
      <EventTopBar belowBanner={draftPreview} />
      <main className="mx-auto w-full max-w-6xl px-5 pb-8 pt-6 lg:px-8">
        {canceled ? (
          <p className="mb-6 border border-white/15 px-4 py-3 font-body text-sm text-white/70">
            No charge was made. Held seats return to the pool in about 30 minutes.
          </p>
        ) : null}

        <div className="lg:grid lg:grid-cols-[minmax(0,1fr)_340px] lg:gap-14">
          <article className="min-w-0">
            <div className="flex items-center justify-between gap-3">
              <div className="flex min-w-0 items-center gap-2">
                <p className="truncate font-body text-sm text-white">{HOST_NAME}</p>
                <span className="inline-flex text-gold" title="Verified host">
                  <BadgeCheck size={16} aria-hidden />
                  <span className="sr-only">Verified host</span>
                </span>
              </div>
              <EventActions slug={event.slug} eventName={event.name} tagline={tagline} />
            </div>

            <h1 className="mt-5 font-display text-4xl font-black leading-[0.95] tracking-tight lg:hidden">
              {event.name}
            </h1>
            {event.doorsAt !== event.startsAt ? (
              <p className="mt-4 font-body text-xs text-white/45">Doors {event.doorsLabel}</p>
            ) : null}
            <p className={`${event.doorsAt !== event.startsAt ? 'mt-1' : 'mt-4'} font-body text-xs uppercase tracking-[0.14em] text-white/40`}>{event.agePolicy}</p>
            <p className="mt-3 font-body text-sm text-white">{event.venue.name}</p>
            <p className="mt-1 font-body text-sm text-white/70 lg:hidden">{when}</p>
            {shortDescription ? (
              <div className="mt-4 rounded-2xl bg-zinc-900 px-4 py-3.5">
                <p className="whitespace-pre-line break-words font-body text-sm leading-relaxed text-white/85">{shortDescription}</p>
              </div>
            ) : null}

            <EventLineup performers={event.lineup} />

            <section className="mt-8 border-t border-white/10 pt-8">
              <h2 className="mb-3 font-body text-xs uppercase tracking-[0.22em] text-white/50">Gallery</h2>
              {images.length > 0 ? (
                <ImageCarousel images={images} variant="gallery" alt={event.name} />
              ) : (
                <div className="flex h-48 items-end border border-white/10 bg-surface p-4">
                  <p className="font-body text-sm text-white/40">Photos from this night will land here.</p>
                </div>
              )}
            </section>

            <section className="mt-8 border-t border-white/10 pt-8">
              <h2 className="mb-3 font-body text-xs uppercase tracking-[0.22em] text-white/50">Location</h2>
              {embedUrl ? (
                <iframe
                  title={`Map of ${event.venue.name}`}
                  src={embedUrl}
                  className="mb-3 h-44 w-full border border-white/10"
                  loading="lazy"
                  referrerPolicy="no-referrer-when-downgrade"
                />
              ) : null}
              {address ? (
                <a href={mapsUrl} target="_blank" rel="noopener noreferrer" className="font-body text-sm text-white underline underline-offset-4">
                  {address}
                </a>
              ) : (
                <p className="font-body text-sm text-white">{event.venue.name}</p>
              )}
              <div className="mt-4">
                <AddToCalendarButton filename={`${event.slug}.ics`} ics={ics} />
              </div>
            </section>

            <section className="mt-8 border-t border-white/10 pt-8">
              <h2 className="mb-3 font-body text-xs uppercase tracking-[0.22em] text-white/50">Hosted by</h2>
              <div className="border border-white/10 p-4">
                <p className="font-body text-white">{HOST_NAME}</p>
                <p className="mt-1 font-body text-xs text-white/45">Verified host</p>
                <div className="mt-4 flex flex-wrap gap-2">
                  <a
                    href={`mailto:${HOST_EMAIL}?subject=${encodeURIComponent(event.name)}`}
                    className="inline-flex h-10 items-center border border-white/20 px-4 font-body text-xs font-semibold uppercase tracking-[0.16em] text-white"
                  >
                    Contact
                  </a>
                  <button
                    type="button"
                    disabled
                    className="inline-flex h-10 cursor-not-allowed items-center border border-white/10 px-4 font-body text-xs uppercase tracking-[0.16em] text-white/35"
                  >
                    Follow · Coming soon
                  </button>
                </div>
              </div>
            </section>

            <EventAbout title={event.name} meta={aboutMeta} longDescription={event.longDescription} />
            <EventSpotifySong trackUrl={event.spotifyTrackUrl} />
          </article>

          <aside className="hidden lg:block">
            <div className="sticky top-20">
              {poster ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={poster} alt="" className="aspect-[4/5] w-full object-cover" />
              ) : (
                <div className="flex aspect-[4/5] items-end border border-white/10 bg-surface p-5">
                  <p className="font-display text-4xl font-black uppercase leading-none">LoveNRnB</p>
                </div>
              )}
              <h1 className="mt-4 font-display text-3xl font-black leading-[0.95] tracking-tight">{event.name}</h1>
              <p className="mt-3 font-body text-sm text-white/70">{when}</p>
            </div>
          </aside>
        </div>
      </main>
      <div className="pb-28">
        <Footer />
      </div>
      <TicketSheet
        slug={event.slug}
        tiers={publicTiers}
        groups={event.groups}
        label={offer.label}
        enabled={offer.enabled && !draftPreview}
      />
    </div>
  )
}
