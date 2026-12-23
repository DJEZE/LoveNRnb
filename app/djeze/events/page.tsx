import type { Metadata } from 'next'
import { DjezeEventCard } from '@/components/djeze/EventCard'
import Link from 'next/link'
import { DJEZE, djezeEvents } from '@/lib/brands/djeze'
import { listPublicEvents } from '@/lib/tickets/catalog'

export const revalidate = 60
export const metadata: Metadata = { title: 'Events' }

export default async function DjezeEventsPage() {
  const { appearances } = djezeEvents(await listPublicEvents().catch(() => []))
  return (
    <section className="px-5 py-16">
      <div className="mx-auto max-w-6xl">
        <h1 className="mb-8 font-display text-6xl font-black uppercase">Events</h1>
        <div className="mb-10 grid gap-px bg-white/10 sm:grid-cols-2">
          {DJEZE.residencies.map((r) => (
            <Link key={r.name} href={r.href} className="bg-black p-5 hover:bg-zinc-950">
              <p className="font-body text-[11px] uppercase tracking-[0.25em] text-white/50">Residency · {r.cadence}</p>
              <p className="mt-1 font-display text-2xl font-black uppercase">{r.name}</p>
              <p className="font-body text-sm text-white/60">{r.where}</p>
            </Link>
          ))}
        </div>
        {appearances.length > 0 ? (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{appearances.map((e) => <DjezeEventCard key={e.id} event={e} />)}</div>
        ) : (
          <p className="font-body text-sm text-white/50">No dates on sale right now. New dates are announced on Instagram and to the list first.</p>
        )}
      </div>
    </section>
  )
}
