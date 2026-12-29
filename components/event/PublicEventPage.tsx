/** @jsxRuntime automatic */
/** @jsxImportSource react */
import type { Metadata } from 'next'
import { EventHost } from '@/components/event/EventHost'
import { metaBrandParams } from '@/lib/meta/brand-params'
import { displayHosts, HOST_CONTACT_EMAIL, hostedByLabel, hostNames, POWERED_BY } from '@/lib/hosts/label'
import { Footer } from '@/components/Footer'
import { EventAbout } from '@/components/event/AboutBlock'
import { EventLineup } from '@/components/event/EventLineup'
import { EventSpotifySong } from '@/components/event/EventSpotifySong'
import { AddToCalendarButton } from '@/components/event/AddToCalendarButton'
import { EventActions } from '@/components/event/EventActions'
import { Navigation } from '@/components/Navigation'
import { TicketSheet } from '@/components/event/TicketSheet'
import { SampleBanner } from '@/components/tickets/SampleBanner'
import { ImageCarousel } from '@/components/tickets/ImageCarousel'
import type { PublicEvent } from '@/lib/tickets/catalog'
import type { EventView } from '@/lib/tickets/preview'
import { eventHidesAddress, eventTagline, formatEventSchedule, publicAddress } from '@/lib/tickets/event-display'
import { eventHeroImages } from '@/lib/tickets/event-images'
import { buildEventIcs } from '@/lib/tickets/ics'
import { buyOffer, publicFromCents } from '@/lib/tickets/offer'
import { MetaViewContent } from '@/components/meta/MetaViewContent'
import { EventViewPing } from '@/components/event/EventViewPing'
import { CanceledNotice } from '@/components/event/CanceledNotice'
import { GuestlistCard } from '@/components/event/GuestlistCard'
import type { PublicGuestlist } from '@/lib/tickets/guestlist-view'
import { Suspense } from 'react'
import { LazyMap } from '@/components/event/LazyMap'


export function eventPageMetadata(view: EventView | null): Metadata {
  if (!view) return { title: 'Event' }
  const { event, draftPreview } = view
  const description = eventTagline(event.description)
  return {
    // The site name is added to titles by default. Skip it when the event already says it.
    title: /lovenrnb/i.test(event.name) ? { absolute: event.name } : event.name,
    description,
    robots: draftPreview || event.isSample ? { index: false, follow: false } : undefined,
    openGraph: draftPreview ? undefined : {
      type: 'website',
      siteName: 'LoveNRnB',
      url: './',
      title: event.name,
      description,
      images: event.heroImageUrl ? [event.heroImageUrl] : undefined,
    },
  }
}

export function PublicEventPage({
  event,
  draftPreview,
  guestlist = null,
}: {
  event: PublicEvent
  draftPreview: boolean
  guestlist?: PublicGuestlist | null
}) {
  const tagline = eventTagline(event.description)
  const shortDescription = event.description.trim()
  const schedule = formatEventSchedule(event.startsAt, event.endsAt)
  const address = publicAddress(event.venue, { hideAddress: eventHidesAddress(event) })
  const images = eventHeroImages(event.heroImageUrl, event.extraImages)
  const fromCents = publicFromCents(event.tiers)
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
    timeZone: event.venue.timezone,
    url: pageUrl,
  })
  const when = `${schedule.date} · ${schedule.time}`
  const hosts = displayHosts(event.hosts, event.brand)
  const metaBrand = metaBrandParams({ hostName: hosts.primary?.name, hostSlug: hosts.primary?.slug, eventId: event.id, eventName: event.name, city: event.venue.city, venue: event.venue.name })
  const aboutMeta = `${schedule.date} | ${event.venue.city || event.venue.name}`
  const shownGuestlist = draftPreview || !guestlist || guestlist.count < 1 ? null : guestlist

  return (
    <div className="min-h-screen bg-black text-white">
      {draftPreview ? (
        <div role="status" className="sticky top-0 z-[60] flex h-9 items-center justify-center bg-amber-400 px-3 text-center font-body text-[11px] font-semibold uppercase tracking-[0.14em] text-black">
          Draft preview: not public yet
        </div>
      ) : null}
      <Navigation topClassName={draftPreview ? 'top-9' : undefined} />
      {draftPreview ? null : <EventViewPing slug={event.slug} />}
      <MetaViewContent eventId={event.id} eventName={event.name} valueCents={fromCents} metaBrand={metaBrand} />
      <div className="pt-20 lg:pt-36">
      {event.isSample ? <SampleBanner /> : null}
      <main className={`mx-auto w-full max-w-6xl px-5 pb-8 lg:px-8 ${images.length > 0 ? 'pt-0 lg:pt-6' : 'pt-6'}`}>
        <Suspense fallback={null}><CanceledNotice /></Suspense>

        <div className="lg:grid lg:grid-cols-[minmax(0,1fr)_340px] lg:gap-14">
          <article className="min-w-0">
            {images.length > 0 ? (
              <div className="relative -mx-5 mb-6 lg:hidden">
                <EventHero images={images} slug={event.slug} eventName={event.name} tagline={tagline} />
              </div>
            ) : null}
            {images.length === 0 ? (
              <div className="flex items-center justify-end gap-3">
                <EventActions slug={event.slug} eventName={event.name} tagline={tagline} />
              </div>
            ) : null}

            {/* The page's one H1. Wide screens show the name beside the photo, so there it is only read aloud. */}
            <h1 className="mt-5 font-display text-4xl font-black leading-[0.95] tracking-tight lg:sr-only">
              {event.name}
            </h1>
            {event.doorsAt !== event.startsAt ? (
              <p className="mt-4 font-body text-xs text-white/45">Doors {event.doorsLabel}</p>
            ) : null}
            <p className={`${event.doorsAt !== event.startsAt ? 'mt-1' : 'mt-4'} font-body text-xs uppercase tracking-[0.14em] text-white/40`}>{event.agePolicy}</p>
            {hosts.primary ? <EventHost hosts={hosts} className="mt-3" /> : null}
            <p className={`${hosts.primary ? 'mt-1' : 'mt-3'} font-body text-sm text-white`}>{event.venue.name}</p>
            <p className="mt-1 font-body text-sm text-white/70 lg:hidden">{when}</p>
            {shownGuestlist ? (
              <GuestlistCard
                slug={event.slug}
                count={shownGuestlist.count}
                displayCount={shownGuestlist.displayCount}
                people={shownGuestlist.people}
                more={shownGuestlist.more}
              />
            ) : null}
            {shortDescription ? (
              <div className="mt-4 rounded-2xl bg-zinc-900 px-4 py-3.5">
                <p className="whitespace-pre-line break-words font-body text-sm leading-relaxed text-white/85">{shortDescription}</p>
              </div>
            ) : null}

            <EventLineup performers={event.lineup} />

            {hosts.primary ? (
            <section className="mt-8 border-t border-white/10 pt-8">
              <h2 className="mb-3 font-body text-xs uppercase tracking-[0.22em] text-white/50">Hosted by</h2>
              <div className="border border-white/10 p-4">
                <p className="font-body text-white">{hostNames(hosts)}</p>
                <p className="mt-1 font-body text-xs text-white/45">Verified host · {POWERED_BY}</p>
                <div className="mt-4">
                  <a
                    href={`mailto:${HOST_CONTACT_EMAIL}?subject=${encodeURIComponent(event.name)}`}
                    className="inline-flex h-10 items-center border border-white/20 px-4 font-body text-xs font-semibold uppercase tracking-[0.16em] text-white"
                  >
                    Contact
                  </a>
                </div>
              </div>
            </section>
            ) : null}

            <EventAbout title={event.name} meta={aboutMeta} longDescription={event.longDescription} />

            <EventSpotifySong trackUrl={event.spotifyTrackUrl} />

            <section className="mt-8 border-t border-white/10 pt-8">
              <h2 className="mb-3 font-body text-xs uppercase tracking-[0.22em] text-white/50">Location</h2>
              {embedUrl ? (
                <LazyMap title={`Map of ${event.venue.name}`} src={embedUrl} />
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
          </article>

          <aside className="hidden lg:block">
            <div className="sticky top-20">
              {images.length > 0 ? (
                <EventHero images={images} slug={event.slug} eventName={event.name} tagline={tagline} frame="poster" />
              ) : (
                <div className="flex aspect-[4/5] items-end border border-white/10 bg-surface p-5">
                  <p className="font-display text-4xl font-black uppercase leading-none">LoveNRnB</p>
                </div>
              )}
              <p aria-hidden="true" className="mt-4 font-display text-3xl font-black leading-[0.95] tracking-tight">{event.name}</p>
              <p className="mt-3 font-body text-sm text-white/70">{when}</p>
            </div>
          </aside>
        </div>
      </main>
      <div className="pb-28">
        <Footer />
      </div>
      </div>
      <TicketSheet
        slug={event.slug}
        eventId={event.id}
        eventName={event.name}
        hostedBy={hostedByLabel(hosts)}
        metaBrand={metaBrand}
        tiers={publicTiers}
        groups={event.groups}
        label={offer.label}
        enabled={offer.enabled && !draftPreview}
        embeddedCheckout={offer.enabled && !draftPreview}
      />
    </div>
  )
}

function EventHero({
  images,
  slug,
  eventName,
  tagline,
  frame = 'hero',
}: {
  images: string[]
  slug: string
  eventName: string
  tagline: string
  frame?: 'hero' | 'poster'
}) {
  return (
    <div className="relative">
      <ImageCarousel images={images} variant="hero" alt={eventName} frame={frame} />
      <EventActions overlay slug={slug} eventName={eventName} tagline={tagline} />
    </div>
  )
}
