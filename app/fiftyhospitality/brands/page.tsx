import { BrandTile } from '@/components/fhg/BrandTile'
import { PageHead } from '@/components/fhg/ui'
import { loadSite, pageMeta } from '@/lib/fhg/page'

export const revalidate = 60
export const generateMetadata = () => pageMeta({ title: 'Our Brands', description: 'LoveNRnB, OFFTHEWALL, Close Quarterz, DJEZE & Friends and 5IFTY Fridays: the brands of Fifty Hospitality Group.', path: '/brands', image: '/images/hero-concert.jpg' })

export default async function Brands() {
  const site = await loadSite()
  const still = site.videos(site.items.filter((i) => i.kind === 'video' && i.brands.includes('closequarterz') && !i.isShort)).at(0) ?? null
  return (
    <>
      <PageHead title="Our Brands" copy="Festivals, concerts, sessions and weekly nights, each with its own crowd and its own sound." />
      <div className="grid gap-[clamp(0.5rem,1vw,1rem)] lg:grid-cols-2">
        {site.brands.map((b, i) => <div key={b.slug} className={i === 0 ? 'lg:col-span-2' : ''}><BrandTile brand={b} feature={i === 0} priority={i === 0} still={b.slug === 'closequarterz' ? still : null} /></div>)}
      </div>
    </>
  )
}
