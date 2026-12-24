import { FLink } from '@/components/fhg/base'
import { ContactForm } from '@/components/fhg/Forms'
import { PageHead } from '@/components/fhg/ui'
import { TICKETS } from '@/lib/fhg/brands'
import { pageMeta } from '@/lib/fhg/page'
import { loadSettings } from '@/lib/fhg/settings'

export const revalidate = 60
export const generateMetadata = () => pageMeta({ title: 'Contact', description: 'Contact Fifty Hospitality Group in Houston, Texas.', path: '/contact' })

export default async function Contact() {
  const { contact } = await loadSettings()
  const row = 'border-t border-white/20 py-5'
  return (
    <>
      <PageHead title="Contact" />
      <div className="fhg-pad pb-32">
        <div className="fhg-wrap grid gap-16 lg:grid-cols-[1fr_1.4fr]">
          <dl className="self-start font-body text-lg [&_a]:underline [&_a]:underline-offset-4 [&_dt]:text-base [&_dt]:text-white/65">
            <div className={row}><dt>Email</dt><dd className="mt-1"><a href={`mailto:${contact.email}`}>{contact.email}</a></dd></div>
            {contact.phone ? <div className={row}><dt>Phone</dt><dd className="mt-1"><a href={`tel:${contact.phone.replace(/[^\d+]/g, '')}`}>{contact.phone}</a></dd></div> : null}
            <div className={row}><dt>Based in</dt><dd className="mt-1">{contact.city}</dd></div>
            <div className={row}><dt>Partnerships</dt><dd className="mt-1"><FLink href="/partnerships#inquire">Send a partnership inquiry</FLink></dd></div>
            <div className={row}><dt>Tickets</dt><dd className="mt-1"><a href={`${TICKETS}/find-tickets`}>Find your tickets</a></dd></div>
            <div className={row}><dt>Work with us</dt><dd className="mt-1"><FLink href="/join">Join our team</FLink></dd></div>
          </dl>
          <ContactForm />
        </div>
      </div>
    </>
  )
}
