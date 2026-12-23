import { FiftyHeading } from '@/components/fifty/Chrome'
import { RequestForm } from '@/components/fifty/RequestForm'

export const metadata = { title: 'Join Our Team' }

export default function FiftyJoin() {
  return (
    <section className="px-5 py-16">
      <div className="mx-auto max-w-3xl">
        <FiftyHeading kicker="Now hiring" title="Join Our Team">
          Promoters, hosts, photographers, videographers and street team. Tell us what you do and where you&apos;ve worked.
        </FiftyHeading>
        <RequestForm kind="join" submitLabel="Apply" />
      </div>
    </section>
  )
}
