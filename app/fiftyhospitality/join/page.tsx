import { pageMeta } from '@/lib/fhg/page'
import { FiftyHeading } from '@/components/fifty/Chrome'
import { RequestForm } from '@/components/fifty/RequestForm'

export const generateMetadata = () => pageMeta({ title: 'Join Our Team', description: 'Work with Fifty Hospitality Group in Houston, Texas.', path: '/join' })

export default function FiftyJoin() {
  return (
    <section className="fhg-pad pb-28 pt-36 sm:pt-44">
      <div className="mx-auto max-w-3xl">
        <FiftyHeading title="Join Our Team">
          Promoters, hosts, photographers, videographers and street team. Tell us what you do and where you&apos;ve worked.
        </FiftyHeading>
        <RequestForm kind="join" submitLabel="Apply" />
      </div>
    </section>
  )
}
