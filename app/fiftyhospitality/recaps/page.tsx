import { AlbumCard } from '@/components/fhg/AlbumCard'
import { RecapTabs } from '@/components/fhg/RecapTabs'
import { VideoFeature, VideoRail } from '@/components/fhg/Theater'
import { Empty, Head, PageHead } from '@/components/fhg/ui'
import { ContentFeed } from '@/components/brands/ContentFeed'
import { contentForSite } from '@/lib/content/store'
import { leadVideo, videoCollections } from '@/lib/fhg/library'
import { loadSite, pageMeta } from '@/lib/fhg/page'

export const revalidate = 60
export const generateMetadata = () => pageMeta({ title: 'Recaps', description: 'Event recaps, artist sessions, DJ sets and photography from every Fifty Hospitality Group brand.', path: '/recaps' })

export default async function Recaps() {
  const [site, news] = await Promise.all([loadSite(), contentForSite('fiftyhospitality', ['announcement'])])
  const lead = leadVideo(site.items)
  const all = site.videos(site.items.filter((i) => i.kind === 'video'))
  const rows = videoCollections(site.items, site.names)
  return (
    <>
      <PageHead title="Recaps"><RecapTabs on="videos" /></PageHead>
      <div className="fhg-pad pb-28">
        <div className="fhg-wrap grid grid-cols-[minmax(0,1fr)] gap-16 lg:gap-20">
          {lead ? <VideoFeature v={site.videos([lead])[0]} list={all} as="h2" /> : <Empty title="Videos are on the way." />}
          {rows.map((r) => <section key={r.key} id={r.key} aria-label={r.title}><h2 className="fhg-d fhg-md mb-6">{r.title}</h2><VideoRail videos={site.videos(r.videos.slice(0, 40))} /></section>)}
          {site.albums.length ? <section aria-label="Gallery"><Head title="Gallery" href="/gallery" action="View all photos" /><div className="grid gap-x-[clamp(1rem,2vw,2rem)] gap-y-14 md:grid-cols-2">{site.albums.slice(0, 4).map((a) => <AlbumCard key={a.slug} a={a} />)}</div></section> : null}
          {news.length ? <section aria-label="Announcements"><ContentFeed items={news} accent="#F3062D" empty="" /></section> : null}
        </div>
      </div>
    </>
  )
}
