import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { AlbumCard } from '@/components/fhg/AlbumCard'
import { EventCard } from '@/components/fhg/Events'
import { FLink, TicketLink, TrackView } from '@/components/fhg/base'
import { PhotoSet } from '@/components/fhg/Gallery'
import { BrandLogo, Cover } from '@/components/fhg/Pic'
import { VideoFeature, VideoRail, VideoStill } from '@/components/fhg/Theater'
import { btnLine, btnRed, btnSolid, Empty, Head, Section, textLink } from '@/components/fhg/ui'
import { FHG_BRANDS, TICKETS } from '@/lib/fhg/brands'
import { loadFridayNight, loadFridays, loadSiteEvents } from '@/lib/fhg/events'
import { leadVideo, photosOf } from '@/lib/fhg/library'
import { PHOTO_SIZES } from '@/lib/fhg/photo-sizes'
import { loadSite, pageMeta } from '@/lib/fhg/page'
import { Fridays } from '@/components/fhg/Fridays'

export const revalidate = 60
type Props = { params: Promise<{ brand: string }> }
export const generateStaticParams = () => FHG_BRANDS.map((b) => ({ brand: b.slug }))

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { brand } = await params
  const b = (await loadSite()).brands.find((x) => x.slug === brand)
  if (!b) return { title: 'Brand not found', robots: { index: false } }
  return pageMeta({ title: b.name, description: b.tagline ?? b.description, path: `/brands/${b.slug}`, image: b.cover })
}

/** The five parts of LoveNRnB, on one page because it is one brand. */
const LOVE = [
  { title: 'Festivals', copy: 'LoveNRnB Fest brings live music, rising talent and R&B culture to Houston every year.', href: `${TICKETS}/fest`, action: 'LoveNRnB Fest', image: '/images/fest-jacquees-stage.jpg', alt: 'Jacquees on stage at LoveNRnB Fest 2026' },
  { title: 'Concerts and touring', copy: 'LoveNRnB Live and Road to LoveNRnB take R&B artists on the road, with DJ sets that keep the energy going all night.', href: `${TICKETS}/live`, action: 'LoveNRnB Live', image: '/images/fest-jacquees-jump.jpg', alt: 'Jacquees jumping on stage in black and white' },
  { title: 'DJ experiences', copy: 'Nights built around the DJ and a room that knows every word.', href: `${TICKETS}/events`, action: 'See dates', image: '/images/valentines-dance-floor.webp', alt: 'Packed dance floor at a LoveNRnB night' },
  { title: 'Special events', copy: "One night experiences like LoveNRnB: The Valentine's Experience.", href: `${TICKETS}/valentines`, action: "The Valentine's Experience", image: '/images/valentines-red-dress.jpg', alt: 'Guest in a red satin dress at a LoveNRnB event' },
  { title: 'SXSW showcases', copy: 'LoveNRnB is an Official SXSW 2027 Showcase Presenter in Austin, Texas.', href: `${TICKETS}/live/sxsw`, action: 'SXSW 2027 information', image: '/images/fest-kaash-crowd.jpg', alt: 'Kaash Paige performing in the crowd at LoveNRnB Fest 2026' },
]

export default async function BrandPage({ params }: Props) {
  const { brand: slug } = await params
  const site = await loadSite()
  const b = site.brands.find((x) => x.slug === slug)
  if (!b) notFound()
  const fridays = b.slug === 'fifty-fridays'
  const [all, weekly, night] = await Promise.all([loadSiteEvents(site.settings), fridays ? loadFridays() : null, fridays ? loadFridayNight() : null])
  const events = all.filter((e) => (e.owners as string[]).includes(b.slug))
  const photoItems = photosOf(site.items, { brand: b.slug })
  const photos = site.photos(photoItems)
  // A phone-shaped cover goes soft stretched across a computer, so wide screens show three side by side.
  const tall = (src: string) => { const s = PHOTO_SIZES[src]; return !!s && s[1] / s[0] > 1.7 }
  const beside = b.cover && tall(b.cover) ? photos.map((p) => p.src).filter((src) => src !== b.cover && tall(src)).slice(0, 2) : []
  const trio = beside.length === 2 ? [b.cover!, ...beside] : null
  const videoItems = site.items.filter((i) => i.kind === 'video' && i.brands.includes(b.slug))
  const lead = leadVideo(videoItems)
  const videos = site.videos(lead ? [lead, ...videoItems.filter((v) => v.key !== lead.key)] : [])
  const albums = site.albums.filter((a) => a.brand === b.slug)
  const cq = b.slug === 'closequarterz'
  const sessions = (c: string) => site.videos(videoItems.filter((v) => v.category === c))
  const youtube = b.socials.find((s) => /youtube/i.test(s.label))
  const tone = b.slug === 'djeze-and-friends' && b.cover === '/images/artists/djeze.jpg' ? 'brightness-[0.62] contrast-125 grayscale' : ''
  const ticketHref = fridays ? weekly!.href : events[0]?.href

  const videoSection = videos.length ? (
    <Section key="videos" label="Videos" className={cq ? '!pt-16' : ''}>
      <Head title={cq ? 'Featured session' : 'Watch'} href="/recaps" action="View All Recaps" />
      <VideoFeature v={videos[0]} list={videos} />
      {cq ? (
        <div className="mt-20 grid grid-cols-[minmax(0,1fr)] gap-16">
          {[['Latest sessions', [...videos].filter((v) => v.date).slice(0, 12)], ['Artist sessions', sessions('artist_session')], ['DJ sessions', sessions('dj_set')], ['The YouTube collection', videos]].map(([t, list]) => (list as typeof videos).length ? <section key={t as string} aria-label={t as string}><h3 className="fhg-d fhg-md mb-6">{t as string}</h3><VideoRail videos={list as typeof videos} /></section> : null)}
          {youtube ? <a href={youtube.href} target="_blank" rel="noopener noreferrer" className={`${btnLine} justify-self-start`}>Close Quarterz on YouTube</a> : null}
        </div>
      ) : videos.length > 1 ? <div className="mt-14"><VideoRail videos={videos.slice(1)} /></div> : null}
    </Section>
  ) : null

  return (
    <div style={{ '--fhg-accent': b.accent } as React.CSSProperties}>
      <TrackView metric="brand_view" id={b.slug} brand={b.name} />
      <header className="relative isolate flex min-h-[92svh] flex-col justify-end overflow-hidden">
        <div className="absolute inset-0 -z-10">
          {trio ? (
            <div className="absolute inset-0 lg:grid lg:grid-cols-3">
              {trio.map((src, i) => <div key={src} className={i ? 'relative hidden lg:block' : 'relative h-full'}><Cover src={src} alt="" sizes="(min-width: 1024px) 34vw, 100vw" priority={!i} position={b.coverPosition} /></div>)}
            </div>
          ) : b.cover ? <Cover src={b.cover} alt="" sizes="100vw" priority position={b.coverPosition} className={tone} /> : videos[0] ? <VideoStill v={videos[0]} /> : null}
          <div className="absolute inset-0 bg-gradient-to-t from-[#090909] via-black/45 to-black/50" />
        </div>
        <div className="fhg-pad pb-14 pt-40"><div className="fhg-wrap">
          <h1><BrandLogo logo={b.logo} name={b.name} priority sizes="520px" className={b.slug === 'lovenrnb' || b.slug === 'djeze-and-friends' ? 'w-56 sm:w-80' : 'w-72 sm:w-[30rem]'} /></h1>
          <p className="mt-8 max-w-2xl font-body text-xl leading-relaxed text-white/90 sm:text-2xl">{b.tagline ?? b.description}</p>
          <div className="mt-9 flex flex-wrap gap-3">
            {ticketHref ? <TicketLink href={ticketHref} slug={fridays ? 'fiftyfridays' : events[0].slug} brand={b.name} className={btnSolid}>{fridays ? 'Book a Friday' : events[0].cta}</TicketLink> : null}
            {b.officialUrl && !fridays ? <a href={b.officialUrl} className={btnLine}>Visit Official Website</a> : null}
          </div>
        </div></div>
      </header>
      <div aria-hidden className="h-1 bg-[var(--fhg-accent)]" />

      {cq ? videoSection : null}
      {weekly ? <Fridays f={weekly} night={night} /> : (
        <Section label="Upcoming events">
          <Head title="Upcoming" href="/calendar" action="Full calendar" />
          {events.length ? <div className="grid gap-x-[clamp(1rem,2vw,2rem)] gap-y-14 sm:grid-cols-2 xl:grid-cols-3">{events.slice(0, 6).map((e) => <EventCard key={e.id} e={e} />)}</div>
            : <Empty title="Next date coming soon."><FLink href="/#newsletter" className={textLink}>Pick {b.name} on our list to hear first</FLink></Empty>}
        </Section>
      )}

      {b.slug === 'lovenrnb' ? (
        <section aria-label="The LoveNRnB experiences" className="bg-black">
          {LOVE.map((x, i) => (
            <div key={x.title} className="grid lg:grid-cols-2">
              <div className={`relative min-h-[24rem] overflow-hidden lg:min-h-[40rem] ${i % 2 ? 'lg:order-2' : ''}`}><Cover src={x.image} alt={x.alt} sizes="(min-width: 1024px) 50vw, 100vw" position="50% 30%" /></div>
              <div className="fhg-pad self-center py-14 lg:py-20"><h2 className="fhg-d fhg-lg">{x.title}</h2><p className="mt-6 max-w-lg font-body text-lg leading-relaxed text-white/80">{x.copy}</p><a href={x.href} className={`${textLink} mt-7 inline-block`}>{x.action}</a></div>
            </div>
          ))}
        </section>
      ) : null}

      {photos.length ? (
        <section aria-label="Photography" className="py-20 sm:py-28">
          <div className="fhg-pad"><div className="fhg-wrap"><Head title={cq ? 'Session photography' : 'Photography'} href={`/gallery?brand=${b.slug}`} action="Open in the gallery" /></div></div>
          <div className="px-[clamp(0.5rem,1vw,1rem)]"><PhotoSet photos={photos.slice(0, 48)} /></div>
        </section>
      ) : null}
      {cq ? null : videoSection}
      {albums.length ? <Section label="Previous experiences" className="bg-black"><Head title="Previous experiences" href="/gallery/albums" action="All albums" /><div className="grid gap-8 md:grid-cols-2">{albums.map((a) => <AlbumCard key={a.slug} a={a} />)}</div></Section> : null}

      <Section label={`Partner with ${b.name}`} className="bg-[#121214]">
        <div className="grid gap-14 lg:grid-cols-2">
          <div><h2 className="fhg-d fhg-lg">Partner with {b.name}</h2><FLink href={`/partnerships?brand=${b.slug}#inquire`} className={`${btnRed} mt-9`}>Send an Inquiry</FLink></div>
          {b.socials.length ? <div className="self-end"><h2 className="font-body text-base text-white/70">Follow {b.name}</h2><ul className="mt-4 flex flex-wrap gap-x-8 gap-y-4">{b.socials.map((s) => <li key={s.href}><a href={s.href} target="_blank" rel="noopener noreferrer" className="fhg-d fhg-md hover:text-[#F3062D]">{s.label}</a></li>)}</ul></div> : null}
        </div>
      </Section>
    </div>
  )
}
