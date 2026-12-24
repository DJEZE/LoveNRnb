import { VideoFeature, VideoRail } from '@/components/fhg/Theater'
import { Empty, PageHead } from '@/components/fhg/ui'
import { leadVideo, videoCollections } from '@/lib/fhg/library'
import { loadSite, pageMeta } from '@/lib/fhg/page'

export const revalidate = 60
export const generateMetadata = () => pageMeta({ title: 'Videos', description: 'Event recaps, artist sessions and DJ sets from every Fifty Hospitality Group brand.', path: '/videos' })

export default async function Videos() {
  const site = await loadSite()
  const lead = leadVideo(site.items)
  const all = site.videos(site.items.filter((i) => i.kind === 'video'))
  const rows = videoCollections(site.items, site.names)
  if (!lead) return <><PageHead title="Videos" /><div className="fhg-pad pb-28"><Empty title="Videos are on the way." /></div></>
  return (
    <>
      <PageHead title="Videos" />
      <div className="fhg-pad pb-28">
        <div className="fhg-wrap">
          <VideoFeature v={site.videos([lead])[0]} list={all} as="h2" />
          <div className="mt-20 grid grid-cols-[minmax(0,1fr)] gap-16 lg:mt-28 lg:gap-20">
            {rows.map((r) => <section key={r.key} id={r.key} aria-label={r.title}><h2 className="fhg-d fhg-md mb-6">{r.title}</h2><VideoRail videos={site.videos(r.videos.slice(0, 40))} /></section>)}
          </div>
        </div>
      </div>
    </>
  )
}
