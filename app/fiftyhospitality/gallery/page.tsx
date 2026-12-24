import { GalleryBrowser } from '@/components/fhg/Gallery'
import { GalleryTabs } from '@/components/fhg/GalleryTabs'
import { TrackView } from '@/components/fhg/base'
import { Empty, PageHead } from '@/components/fhg/ui'
import { interleave, photosOf } from '@/lib/fhg/library'
import { loadSite, pageMeta } from '@/lib/fhg/page'
import { PAGE_SIZE } from '@/lib/fhg/view'

export const revalidate = 60
export const generateMetadata = () => pageMeta({ title: 'Gallery', description: 'Photography from LoveNRnB, OFFTHEWALL, Close Quarterz, DJEZE & Friends and 5IFTY Fridays.', path: '/gallery', image: '/images/fest-kaash-crowd.jpg' })

export default async function Gallery() {
  const site = await loadSite()
  const all = interleave(photosOf(site.items))
  const facets = {
    brands: [...site.names, { slug: 'fifty-hospitality', name: 'Fifty Hospitality' }],
    cities: [...new Set(all.map((p) => p.city).filter((x): x is string => !!x))].sort(),
    years: [...new Set(all.map((p) => p.date?.slice(0, 4)).filter((x): x is string => !!x))].sort().reverse(),
    albums: site.albums.map((a) => ({ slug: a.slug, title: a.title })),
  }
  return (
    <>
      <TrackView metric="gallery_view" id="gallery" />
      <PageHead title="Gallery"><GalleryTabs on="all" /></PageHead>
      <div className="px-[clamp(0.5rem,1vw,1rem)] pb-28">
        {all.length ? <GalleryBrowser first={site.photos(all.slice(0, PAGE_SIZE))} total={all.length} facets={facets} /> : <Empty title="Photos are on the way.">New albums appear here as soon as they are published.</Empty>}
      </div>
    </>
  )
}
