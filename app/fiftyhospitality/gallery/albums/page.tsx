import { GalleryTabs } from '@/components/fhg/GalleryTabs'
import { AlbumCard } from '@/components/fhg/AlbumCard'
import { Empty, PageHead } from '@/components/fhg/ui'
import { loadSite, pageMeta } from '@/lib/fhg/page'

export const revalidate = 60
export const generateMetadata = () => pageMeta({ title: 'Event Albums', description: 'Event photo albums from every Fifty Hospitality Group brand.', path: '/gallery/albums', image: '/images/fest-kaash-crowd.jpg' })

export default async function Albums() {
  const { albums } = await loadSite()
  return (
    <>
      <PageHead title="Gallery"><GalleryTabs on="albums" /></PageHead>
      <div className="fhg-pad pb-28"><div className="fhg-wrap">
        {albums.length ? <div className="grid gap-x-[clamp(1rem,2vw,2rem)] gap-y-14 md:grid-cols-2">{albums.map((a) => <AlbumCard key={a.slug} a={a} />)}</div> : <Empty title="Albums are on the way." />}
      </div></div>
    </>
  )
}
