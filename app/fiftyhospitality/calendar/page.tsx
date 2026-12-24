import { FLink, TrackView } from '@/components/fhg/base'
import { CalendarList } from '@/components/fhg/CalendarList'
import { JsonLd, PageHead } from '@/components/fhg/ui'
import { calendarList, loadFridays, selectEvents } from '@/lib/fhg/events'
import { absolute, loadSite, pageMeta } from '@/lib/fhg/page'
import { listPublicEvents, type PublicEvent } from '@/lib/tickets/catalog'

export const revalidate = 60
export const generateMetadata = () => pageMeta({ title: 'Calendar', description: 'Upcoming festivals, concerts and nights from LoveNRnB, OFFTHEWALL, Close Quarterz, DJEZE & Friends and 5IFTY Fridays.', path: '/calendar' })

export default async function Calendar() {
  const site = await loadSite()
  const [all, fridays] = await Promise.all([listPublicEvents().catch(() => [] as PublicEvent[]), loadFridays()])
  const now = new Date()
  const events = selectEvents(all, site.settings, now)
  const fri = site.brands.find((b) => b.slug === 'fifty-fridays')
  const months = calendarList(all, site.settings, fri && fridays.live ? fridays : null, now)
  return (
    <>
      <PageHead title="Calendar" />
      <TrackView metric="event_view" id="events" />
      <div className="fhg-pad pb-28"><div className="fhg-wrap">
        {months.length ? <CalendarList months={months} /> : <p className="border-t border-white/20 py-12 font-body text-lg text-white/70">New dates are being finalized. <FLink href="/#newsletter" className="fhg-line text-white">Join the list</FLink> to hear first.</p>}
      </div></div>
      {events.length ? (
        <JsonLd data={{
          '@context': 'https://schema.org', '@graph': events.map((e) => ({
            '@type': 'Event', name: e.name, startDate: e.startsAt, ...(e.endsAt ? { endDate: e.endsAt } : {}), eventStatus: 'https://schema.org/EventScheduled', eventAttendanceMode: 'https://schema.org/OfflineEventAttendanceMode',
            ...(e.image ? { image: absolute(e.image) } : {}), url: e.href.split('?')[0], organizer: { '@type': 'Organization', name: e.hostedBy.replace(/^Hosted by /, '') },
            location: { '@type': 'Place', name: e.venue, address: { '@type': 'PostalAddress', streetAddress: e.address, addressLocality: e.city, addressRegion: e.state, addressCountry: 'US' } },
            ...(e.priceCents != null && e.status !== 'info' ? { offers: { '@type': 'Offer', price: (e.priceCents / 100).toFixed(2), priceCurrency: 'USD', availability: 'https://schema.org/InStock', url: e.href.split('?')[0] } } : {}),
          })),
        }} />
      ) : null}
    </>
  )
}
