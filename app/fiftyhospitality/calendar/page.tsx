import { EventBrowser } from '@/components/fhg/Events'
import { MonthCalendar } from '@/components/fhg/MonthCalendar'
import { JsonLd, PageHead } from '@/components/fhg/ui'
import { loadFridays, loadSiteEvents } from '@/lib/fhg/events'
import { absolute, loadSite, pageMeta } from '@/lib/fhg/page'

export const revalidate = 60
export const generateMetadata = () => pageMeta({ title: 'Calendar', description: 'Upcoming festivals, concerts and nights from LoveNRnB, OFFTHEWALL, Close Quarterz, DJEZE & Friends and 5IFTY Fridays.', path: '/calendar' })

export default async function Calendar() {
  const site = await loadSite()
  const [events, fridays] = await Promise.all([loadSiteEvents(site.settings), loadFridays()])
  const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Chicago', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date())
  const fri = site.brands.find((b) => b.slug === 'fifty-fridays')
  return (
    <>
      <PageHead title="Calendar" />
      <div className="fhg-pad pb-28"><div className="fhg-wrap"><MonthCalendar events={events} fridays={fri && fridays.live ? fridays : null} today={today} /><div className="mt-24" /><EventBrowser events={events} fridays={fri && fridays.live ? fridays : null} fridaysImage={fri?.cover ?? '/images/fiftyhospitality/fridays-01.jpg'} brands={site.names} /></div></div>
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
