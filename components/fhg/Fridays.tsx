import { FF } from '@/lib/fiftyfridays/config'
import type { PublicNight } from '@/lib/fiftyfridays/public'
import type { FridaySummary } from '@/lib/fhg/events'
import { formatCents } from '@/lib/tickets/money'
import { TicketLink } from './base'
import { btnLine, btnSolid, Empty, Head, Section } from './ui'

/** Every open Friday, how to get in, and answers. Booking itself stays on the 5IFTY Fridays page. */
export function Fridays({ f, night }: { f: FridaySummary; night: PublicNight | null }) {
  const go = (hash: string) => { const [path, q] = (f.next ? f.dates.find((d) => d.date === f.next!.date)!.href : f.href).split('?'); return `${path}?${q}#${hash}` }
  const ways = night ? [
    ...(night.rsvp ? [{ title: 'Guestlist and RSVP', copy: `Ladies get in free${night.ladiesUntil ? ` until ${night.ladiesUntil}` : ''} with an RSVP. Each RSVP is a QR code that lets in one person, once.`, action: 'RSVP', hash: 'rsvp' }] : []),
    { title: 'Section reservations', copy: `The ${formatCents(night.sectionFeeCents, 'usd')} reservation fee holds your section and covers entry for up to ${night.sectionGuests} guests. Bottles are separate: each section has a 2 to 5 bottle minimum paid at the venue.`, action: 'Reserve a Section', hash: 'section' },
    ...(night.celebration.enabled ? [{ title: 'Birthdays and celebrations', copy: `The reservation fee is waived on selected 2 bottle sections for birthdays, anniversaries and graduations. The bottle minimum still applies.${night.celebration.approval ? ' Our team approves each request.' : ''}`, action: 'Celebrate With Us', hash: 'celebrate' }] : []),
  ] : []
  const address = `${FF.venue.address}, ${FF.venue.city}, ${FF.venue.state} ${FF.venue.postalCode}`
  const faq: [string, string][] = [
    ['How old do I have to be?', '18 or older to enter and 21 or older to drink. Everyone needs a valid ID.'],
    ['Does the section fee include bottles?', 'No. The fee holds your section. The bottle minimum is bought at the venue that night. Tax, gratuity and venue charges may be added there.'],
    ['Where do I find my tickets?', 'In your email, and in your LoveNRnB account and app under My Tickets if you use the same email.'],
    ['Can I use my QR code twice?', 'No. Every QR code works once.'],
  ]
  return (
    <>
      <Section label="Upcoming Fridays">
        <Head title="Upcoming Fridays" />
        {f.dates.length ? (
          <ul>
            {f.dates.map((d) => (
              <li key={d.date} className="flex flex-wrap items-center justify-between gap-x-8 gap-y-4 border-t border-white/20 py-6">
                <div><p className="fhg-d fhg-md"><time dateTime={d.date}>{d.label}</time></p><p className="mt-2 font-body text-base text-white/70">{f.venue}, {f.city}, TX</p></div>
                {d.open ? <TicketLink href={d.href} slug="fiftyfridays" brand="5IFTY Fridays" className={btnSolid}>RSVP and Sections</TicketLink> : <span className="font-body text-base text-white/60">Closed</span>}
              </li>
            ))}
          </ul>
        ) : <Empty title="Dates open soon.">Follow <a href={FF.instagram.href} className="underline underline-offset-4">{FF.instagram.handle}</a> for the opening date.</Empty>}
      </Section>
      {ways.length ? (
        <Section label="How to get in" className="bg-black">
          <div className="grid gap-14 lg:grid-cols-3 lg:gap-12">
            {ways.map((w) => <div key={w.title} className="flex flex-col items-start"><h2 className="fhg-d fhg-md">{w.title}</h2><p className="mb-8 mt-5 font-body text-lg leading-relaxed text-white/80">{w.copy}</p><TicketLink href={go(w.hash)} slug="fiftyfridays" brand="5IFTY Fridays" className={`${btnLine} mt-auto`}>{w.action}</TicketLink></div>)}
          </div>
        </Section>
      ) : null}
      <Section label="Venue and questions">
        <div className="grid gap-16 lg:grid-cols-2">
          <div>
            <h2 className="fhg-d fhg-lg">{FF.venue.name}</h2>
            <p className="mt-6 font-body text-lg text-white/80"><a className="underline underline-offset-4" href={`https://maps.google.com/?q=${encodeURIComponent(`${FF.venue.name}, ${address}`)}`} target="_blank" rel="noopener noreferrer">{address}</a></p>
            {night ? <p className="mt-3 font-body text-lg text-white/80">Doors {night.doors}. Close {night.close}.</p> : null}
            <p className="mt-3 font-body text-lg text-white/80">{f.age}</p>
          </div>
          <div><h2 className="fhg-d fhg-md mb-4">Questions</h2>{faq.map(([q, a]) => <details key={q} className="border-t border-white/20 py-5"><summary className="cursor-pointer font-body text-lg font-semibold">{q}</summary><p className="mt-3 font-body text-lg leading-relaxed text-white/75">{a}</p></details>)}</div>
        </div>
      </Section>
    </>
  )
}
