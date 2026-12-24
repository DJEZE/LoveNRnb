import { pageMeta } from '@/lib/fhg/page'
import { FiftyHeading } from '@/components/fifty/Chrome'
import { RequestForm } from '@/components/fifty/RequestForm'
import { loadFiftyPageData } from '@/lib/brands/fifty-data'

export const dynamic = 'force-dynamic'
export const generateMetadata = () => pageMeta({ title: 'VIP & Sections', description: 'Reserve a section with Fifty Hospitality Group.', path: '/vip' })

export default async function FiftyVip({ searchParams }: { searchParams: Promise<{ occasion?: string; event?: string }> }) {
  const sp = await searchParams
  const { options, sections } = await loadFiftyPageData()
  const birthday = sp.occasion === 'birthday'
  return (
    <section className="fhg-pad pb-28 pt-36 sm:pt-44">
      <div className="mx-auto max-w-3xl">
        <FiftyHeading title={birthday ? 'Celebrate With Us' : 'Reserve a Section'}>
          Pick your night and section. Every section shows its reservation fee and bottle minimum before you send anything. Our team confirms by text or email; nothing is charged here.
        </FiftyHeading>
        {options.length === 0 ? (
          <p className="font-body text-sm text-white/50">No nights are open for reservations yet.</p>
        ) : (
          <RequestForm kind={birthday ? 'birthday' : 'section'} events={options} sections={sections} defaultEventId={sp.event} submitLabel={birthday ? 'Send birthday request' : 'Request this section'} />
        )}
      </div>
    </section>
  )
}
