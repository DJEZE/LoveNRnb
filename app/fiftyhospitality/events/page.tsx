import { DjezeEventCard } from '@/components/djeze/EventCard'
import { FiftyHeading } from '@/components/fifty/Chrome'
import { loadFiftyPageData } from '@/lib/brands/fifty-data'

export const revalidate = 60
export const metadata = { title: 'Events' }

export default async function FiftyEvents() {
  const { events } = await loadFiftyPageData()
  return (
    <section className="px-5 py-16">
      <div className="mx-auto max-w-6xl">
        <FiftyHeading kicker="Fifty Hospitality" title="Events">Weekly nights, monthly experiences, artist walkthroughs and holiday weekends.</FiftyHeading>
        {events.length > 0 ? (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{events.map((e) => <DjezeEventCard key={e.id} event={e} source="fiftyhospitality" />)}</div>
        ) : (
          <p className="font-body text-sm text-white/50">No events on sale right now. New nights are announced soon.</p>
        )}
      </div>
    </section>
  )
}
