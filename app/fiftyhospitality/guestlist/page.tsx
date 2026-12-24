import { pageMeta } from '@/lib/fhg/page'
import { FiftyHeading } from '@/components/fifty/Chrome'
import { RequestForm } from '@/components/fifty/RequestForm'
import { loadFiftyPageData } from '@/lib/brands/fifty-data'

export const dynamic = 'force-dynamic'
export const generateMetadata = () => pageMeta({ title: 'Guestlist', description: 'Join the guestlist for Fifty Hospitality Group nights.', path: '/guestlist' })

export default async function FiftyGuestlist({ searchParams }: { searchParams: Promise<{ event?: string }> }) {
  const sp = await searchParams
  const { options } = await loadFiftyPageData()
  return (
    <section className="fhg-pad pb-28 pt-36 sm:pt-44">
      <div className="mx-auto max-w-3xl">
        <FiftyHeading title="Join Guestlist">
          Add your name and your party. Guestlist closes at the posted cutoff or when it fills. 21+ with valid ID. Entry is at the venue&apos;s discretion.
        </FiftyHeading>
        {options.length === 0 ? (
          <p className="font-body text-sm text-white/50">No guestlists are open right now.</p>
        ) : (
          <RequestForm kind="guestlist" events={options} defaultEventId={sp.event} submitLabel="Join Guestlist" />
        )}
      </div>
    </section>
  )
}
