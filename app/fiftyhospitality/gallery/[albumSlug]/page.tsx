import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { EventCard } from '@/components/fhg/Events'
import { FLink, TrackView } from '@/components/fhg/base'
import { PhotoSet } from '@/components/fhg/Gallery'
import { Cover } from '@/components/fhg/Pic'
import { VideoRail } from '@/components/fhg/Theater'
import { AlbumCard } from '@/components/fhg/AlbumCard'
import { Head, Section, textLink } from '@/components/fhg/ui'
import { isBrand, ownerName } from '@/lib/fhg/brands'
import { loadSiteEvents } from '@/lib/fhg/events'
import { photosOf } from '@/lib/fhg/library'
import { loadSite, pageMeta } from '@/lib/fhg/page'
import { longDate } from '@/lib/fhg/view'

export const revalidate = 60
// Built on first visit, then cached.
export const generateStaticParams = () => []
type Props = { params: Promise<{ albumSlug: string }> }

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { albumSlug } = await params
  const a = (await loadSite()).albums.find((x) => x.slug === albumSlug)
  if (!a) return { title: 'Album not found', robots: { index: false } }
  return pageMeta({ title: a.title, description: a.description ?? `${a.count} photos from ${a.title}${a.venue ? ` at ${a.venue}` : ''}.`, path: `/gallery/${a.slug}`, image: a.cover })
}

export default async function AlbumPage({ params }: Props) {
  const { albumSlug } = await params
  const site = await loadSite()
  const a = site.albums.find((x) => x.slug === albumSlug)
  if (!a) notFound()
  const photos = site.photos(photosOf(site.items, { album: a.slug })).map((p) => ({ ...p, album: null, download: a.downloads }))
  const own = site.items.filter((i) => i.kind === 'video' && i.albums.includes(a.slug))
  const videos = site.videos(own.length ? own : site.items.filter((i) => i.kind === 'video' && i.brands.includes(a.brand)).slice(0, 8))
  const events = (await loadSiteEvents(site.settings)).filter((e) => e.owners.includes(a.brand)).slice(0, 3)
  const more = site.albums.filter((x) => x.slug !== a.slug).slice(0, 2)
  return (
    <>
      <TrackView metric="album_view" id={a.slug} brand={ownerName(a.brand)} />
      <header className="relative isolate flex min-h-[70svh] flex-col justify-end overflow-hidden">
        {a.cover ? <div className="absolute inset-0 -z-10"><Cover src={a.cover} alt="" sizes="100vw" priority position="50% 28%" /><div className="absolute inset-0 bg-gradient-to-t from-[#090909] via-black/30 to-black/50" /></div> : null}
        <div className="fhg-pad pb-12 pt-40"><div className="fhg-wrap">
          <h1 className="fhg-d fhg-xl">{a.title}</h1>
          <p className="mt-6 font-body text-lg text-white/85">{[longDate(a.date), a.venue, a.city].filter(Boolean).join(' · ')}</p>
          {a.description ? <p className="mt-3 max-w-xl font-body text-lg text-white/75">{a.description}</p> : null}
          <p className="mt-3 font-body text-base text-white/75">{isBrand(a.brand) ? <FLink href={`/brands/${a.brand}`} className="fhg-line">{ownerName(a.brand)}</FLink> : ownerName(a.brand)} · {a.count} {a.count === 1 ? 'photo' : 'photos'}{a.photographer ? ` · Photos by ${a.photographer}` : ''}</p>
        </div></div>
      </header>
      <div className="px-[clamp(0.5rem,1vw,1rem)]"><PhotoSet photos={photos} /></div>
      {videos.length ? <Section label="Related videos" className="!pb-0"><Head title={own.length ? 'Watch' : `More from ${ownerName(a.brand)}`} href="/recaps" action="View All Recaps" /><VideoRail videos={videos} /></Section> : null}
      {events.length ? <Section label="Related events" className="!pb-0"><Head title="Coming up" href="/calendar" action="Full calendar" /><div className="grid gap-x-8 gap-y-14 sm:grid-cols-2 xl:grid-cols-3">{events.map((e) => <EventCard key={e.id} e={e} />)}</div></Section> : null}
      {more.length ? <Section label="More albums"><Head title="More albums" href="/gallery/albums" action="All albums" /><div className="grid gap-8 md:grid-cols-2">{more.map((x) => <AlbumCard key={x.slug} a={x} />)}</div></Section> : <Section><FLink href="/gallery/albums" className={textLink}>All albums</FLink></Section>}
    </>
  )
}
