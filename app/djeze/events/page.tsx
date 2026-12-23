import type { Metadata } from 'next'
import { DjezeEventCard } from '@/components/djeze/EventCard'
import { djezeEvents } from '@/lib/brands/djeze'
import { listPublicEvents } from '@/lib/tickets/catalog'

export const revalidate = 60
export const metadata: Metadata = { title: 'Events' }

export default async function DjezeEventsPage() {
  const { appearances } = djezeEvents(await listPublicEvents().catch(() => []))
  return (
    <section className="px-5 py-16">
      <div className="mx-auto max-w-6xl">
        <h1 className="mb-8 font-display text-6xl font-black uppercase">Events</h1>
        {appearances.length > 0 ? (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{appearances.map((e) => <DjezeEventCard key={e.id} event={e} />)}</div>
        ) : (
          <p className="font-body text-sm text-white/50">No dates on sale right now. New dates are announced on Instagram and to the list first.</p>
        )}
      </div>
    </section>
  )
}
