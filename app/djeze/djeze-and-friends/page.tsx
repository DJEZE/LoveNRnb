import type { Metadata } from 'next'
import { DjezeEventCard } from '@/components/djeze/EventCard'
import { DjezeSubscribe } from '@/components/djeze/Subscribe'
import { DJEZE_AND_FRIENDS, djezeEvents, residencySchedule, ticketUrl } from '@/lib/brands/djeze'
import { listPublicEvents } from '@/lib/tickets/catalog'

export const revalidate = 60

export const metadata: Metadata = {
  title: 'DJEZE & Friends',
  description: 'DJEZE & Friends: curated nightlife and DJ experiences. Monthly residency at Bald Kitty, Houston. 21+.',
  openGraph: { type: 'website', title: 'DJEZE & Friends', description: 'Monthly residency at Bald Kitty, Houston. 21+. Tickets powered by LoveNRnB.' },
}

function prettyDate(date: string) {
  return new Intl.DateTimeFormat('en-US', { timeZone: 'UTC', weekday: 'short', month: 'long', day: 'numeric' }).format(new Date(`${date}T12:00:00Z`))
}

export default async function DjezeAndFriends() {
  const events = await listPublicEvents().catch(() => [])
  const { friends } = djezeEvents(events)
  const schedule = residencySchedule(friends)
  const r = DJEZE_AND_FRIENDS.residency
  const [next, ...more] = friends

  return (
    <>
      <section className="px-5 pb-10 pt-16">
        <div className="mx-auto max-w-6xl">
          <p className="font-body text-xs uppercase tracking-[0.3em] text-white/50">Hosted by DJEZE &amp; Friends</p>
          <h1 className="mt-3 font-display text-6xl font-black uppercase leading-[0.85] tracking-tight sm:text-8xl">DJEZE<br />&amp; Friends</h1>
          <p className="mt-5 max-w-xl font-body text-base text-white/70">Curated nightlife and DJ experiences. The residency lives at {r.venue} in {r.city}, {r.state}, and travels to other cities and rooms.</p>
          <p className="mt-2 font-body text-xs uppercase tracking-[0.2em] text-white/50">Strictly {r.age} · {r.venue} capacity {r.capacity}</p>
        </div>
      </section>

      {next ? (
        <section className="px-5 pb-12">
          <div className="mx-auto max-w-6xl"><DjezeEventCard event={next} featured source="djeze-and-friends" /></div>
        </section>
      ) : null}

      {more.length > 0 ? (
        <section className="px-5 pb-12">
          <div className="mx-auto grid max-w-6xl gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {more.map((e) => <DjezeEventCard key={e.id} event={e} source="djeze-and-friends" />)}
          </div>
        </section>
      ) : null}

      {schedule.length > 0 ? (
        <section className="border-t border-white/10 px-5 py-14">
          <div className="mx-auto max-w-6xl">
            <h2 className="font-display text-3xl font-black uppercase">2027 residency · {r.venue}</h2>
            <ul className="mt-6 divide-y divide-white/10 border-y border-white/10">
              {schedule.map(({ date, event }) => (
                <li key={date} className="flex flex-wrap items-center justify-between gap-3 py-4">
                  <div>
                    <p className="font-display text-xl font-black uppercase">{prettyDate(date)}</p>
                    <p className="font-body text-xs text-white/50">{event ? `${event.venue.name} · ${event.venue.city}, ${event.venue.state}` : `${r.venue} · ${r.city}, ${r.state}`} · {r.age}</p>
                  </div>
                  {event ? (
                    <a href={ticketUrl(event.slug, 'djeze-and-friends')} className="bg-white px-5 py-2.5 font-body text-xs font-bold uppercase tracking-[0.2em] text-black">Get Tickets</a>
                  ) : (
                    <a href="#join" className="border border-white/30 px-5 py-2.5 font-body text-xs font-bold uppercase tracking-[0.2em] text-white/70">Get notified</a>
                  )}
                </li>
              ))}
            </ul>
          </div>
        </section>
      ) : null}

      <section className="border-t border-white/10 px-5 py-14">
        <div className="mx-auto grid max-w-6xl gap-8 md:grid-cols-2">
          <div>
            <h2 className="font-display text-3xl font-black uppercase">Guest DJs</h2>
            <p className="mt-2 font-body text-sm text-white/60">Each night DJEZE brings friends behind the decks. Guest DJs are announced on each event page and on Instagram.</p>
          </div>
          <div>
            <h2 className="font-display text-3xl font-black uppercase">The room</h2>
            <p className="mt-2 font-body text-sm text-white/60">{r.venue}, {r.city}. {r.age} only, with ID. Capacity is limited, so tickets can sell out.</p>
          </div>
        </div>
      </section>

      <div id="join">
        <DjezeSubscribe title="Never miss a DJEZE & Friends" note="Get the next date and guest DJs first." />
      </div>
    </>
  )
}
