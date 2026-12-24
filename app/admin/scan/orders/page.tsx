import { notRecurring } from '@/lib/fiftyfridays/config'
import Link from 'next/link'
import { requireAdminPage } from '@/lib/admin/page-guard'
import { getPrisma } from '@/lib/tickets/db'
import { formatChicagoDate } from '@/lib/tickets/zoned-time'

export const dynamic = 'force-dynamic'

export default async function ScanOrdersPickerPage() {
  await requireAdminPage()
  const events = await getPrisma().event.findMany({
    where: { status: { not: 'cancelled' }, ...notRecurring },
    orderBy: { startsAt: 'desc' },
    take: 40,
    select: {
      id: true,
      name: true,
      startsAt: true,
      venue: { select: { name: true, city: true } },
    },
  })

  return (
    <div className="min-h-full bg-black text-white">
      <header className="sticky top-0 z-10 flex items-center gap-3 border-b border-zinc-800 bg-zinc-950 px-4 py-3 pt-[max(0.75rem,env(safe-area-inset-top))]">
        <Link
          href="/admin/scan"
          aria-label="Back"
          className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-zinc-800"
        >
          <svg className="h-5 w-5" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" />
          </svg>
        </Link>
        <h1 className="text-lg font-semibold">Orders</h1>
      </header>
      <div className="px-4 py-4">
        <p className="mb-3 text-sm text-zinc-400">Choose an event</p>
        {events.length === 0 ? (
          <p className="text-sm text-zinc-500">No events yet.</p>
        ) : (
          <ul className="flex flex-col gap-2">
            {events.map((event) => {
              const when = formatChicagoDate(event.startsAt)
              return (
                <li key={event.id}>
                  <Link
                    href={`/admin/events/${event.id}/orders`}
                    className="flex min-h-[4.5rem] flex-col justify-center rounded-2xl bg-zinc-900 px-4 py-3"
                  >
                    <span className="text-base font-semibold text-white">{event.name}</span>
                    <span className="text-sm text-zinc-400">{when} · {event.venue.name}, {event.venue.city}</span>
                  </Link>
                </li>
              )
            })}
          </ul>
        )}
      </div>
    </div>
  )
}
