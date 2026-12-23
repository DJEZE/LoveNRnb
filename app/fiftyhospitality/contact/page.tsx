import { FiftyHeading } from '@/components/fifty/Chrome'
import { RequestForm } from '@/components/fifty/RequestForm'
import { FIFTY } from '@/lib/brands/fifty'

export const metadata = { title: 'Contact' }

export default function FiftyContact() {
  return (
    <section className="px-5 py-16">
      <div className="mx-auto max-w-3xl">
        <FiftyHeading kicker="Fifty Hospitality" title="Contact">
          Private events, partnerships and anything else. Ticket questions: <a href={`mailto:${FIFTY.contactEmail}`} className="underline">{FIFTY.contactEmail}</a>.
        </FiftyHeading>
        <RequestForm kind="contact" submitLabel="Send message" />
      </div>
    </section>
  )
}
