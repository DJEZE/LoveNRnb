import { pageMeta } from '@/lib/fhg/page'
import { ContentFeed } from '@/components/brands/ContentFeed'
import { FiftyHeading } from '@/components/fifty/Chrome'
import { contentForSite } from '@/lib/content/store'

export const revalidate = 60
export const generateMetadata = () => pageMeta({ title: 'Recaps', description: 'Event recaps from Fifty Hospitality Group.', path: '/recaps' })

export default async function FiftyRecaps() {
  const items = await contentForSite('fiftyhospitality', ['recap', 'gallery', 'video', 'announcement'])
  return (
    <section className="fhg-pad pb-28 pt-36 sm:pt-44">
      <div className="mx-auto max-w-5xl">
        <FiftyHeading title="Recaps">Photos and video from recent nights.</FiftyHeading>
        <ContentFeed items={items} accent="#F3062D" empty="Recaps from recent nights are posted here." />
      </div>
    </section>
  )
}
