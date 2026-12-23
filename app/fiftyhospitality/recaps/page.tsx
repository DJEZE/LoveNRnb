import { ContentFeed } from '@/components/brands/ContentFeed'
import { FiftyHeading } from '@/components/fifty/Chrome'
import { contentForSite } from '@/lib/content/store'

export const revalidate = 60
export const metadata = { title: 'Recaps' }

export default async function FiftyRecaps() {
  const items = await contentForSite('fiftyhospitality', ['recap', 'gallery', 'video', 'announcement'])
  return (
    <section className="px-5 py-16">
      <div className="mx-auto max-w-5xl">
        <FiftyHeading kicker="Fifty Hospitality" title="Recaps">Photos and video from recent nights.</FiftyHeading>
        <ContentFeed items={items} accent="#F3062D" empty="Recaps from recent nights are posted here." />
      </div>
    </section>
  )
}
