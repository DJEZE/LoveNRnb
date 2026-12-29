import Image from 'next/image'
import Link from 'next/link'
import { DjezeEventCard } from '@/components/djeze/EventCard'
import { DjezeSubscribe } from '@/components/djeze/Subscribe'
import { DJEZE, djezeEvents } from '@/lib/brands/djeze'
import { listPublicEvents } from '@/lib/tickets/catalog'

export const revalidate = 60
export const metadata = { title: { absolute: 'DJEZE — Founder, DJ, Curator' } }

export default async function DjezeHome() {
  const events = await listPublicEvents().catch(() => [])
  const { friends, appearances } = djezeEvents(events)
  const featured = friends[0] ?? appearances[0] ?? null
  const rest = appearances.filter((e) => e.id !== featured?.id).slice(0, 6)

  return (
    <>
      {/* 1. Hero */}
      <section className="relative isolate flex min-h-[88vh] items-end overflow-hidden px-5 pb-14">
        <Image src={DJEZE.photo} alt="DJEZE" fill priority sizes="100vw" className="-z-10 object-cover object-top opacity-70" />
        <div className="absolute inset-0 -z-10 bg-gradient-to-t from-black via-black/40 to-transparent" />
        <div className="mx-auto w-full max-w-6xl">
          <p className="font-body text-xs uppercase tracking-[0.3em] text-white/70">{DJEZE.roles.join(' · ')}</p>
          <h1 className="mt-3 font-display text-[22vw] font-black uppercase leading-[0.8] tracking-tighter sm:text-[11rem]">DJEZE</h1>
          <div className="mt-6 flex flex-wrap gap-3">
            {featured ? (
              <Link href="#featured" className="bg-white px-6 py-3 font-body text-xs font-bold uppercase tracking-[0.2em] text-black">Get Tickets</Link>
            ) : null}
            <Link href="/djeze/contact" className="border border-white/40 px-6 py-3 font-body text-xs font-bold uppercase tracking-[0.2em]">Book DJEZE</Link>
          </div>
        </div>
      </section>

      {/* 2. Featured DJEZE & Friends */}
      {featured ? (
        <section id="featured" className="px-5 py-16">
          <div className="mx-auto max-w-6xl">
            <p className="mb-4 font-body text-xs uppercase tracking-[0.3em] text-white/50">Next up</p>
            <DjezeEventCard event={featured} featured />
          </div>
        </section>
      ) : null}

      {/* 3. Upcoming appearances */}
      <section className="px-5 py-12">
        <div className="mx-auto max-w-6xl">
          <div className="mb-6 flex items-end justify-between">
            <h2 className="font-display text-4xl font-black uppercase">Upcoming</h2>
            <Link href="/djeze/events" className="font-body text-xs uppercase tracking-[0.2em] text-white/60 hover:text-white">All dates</Link>
          </div>
          {rest.length > 0 ? (
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{rest.map((e) => <DjezeEventCard key={e.id} event={e} />)}</div>
          ) : (
            <p className="font-body text-sm text-white/50">{featured ? 'More dates coming soon.' : 'New dates are announced here first. Join the list below.'}</p>
          )}
        </div>
      </section>

      {/* 4. Founder intro + stats */}
      <section className="border-t border-white/10 px-5 py-16">
        <div className="mx-auto grid max-w-6xl gap-10 md:grid-cols-2">
          <div>
            <p className="font-body text-xs uppercase tracking-[0.3em] text-white/50">Founder · DJ · Curator</p>
            <h2 className="mt-3 font-display text-4xl font-black uppercase leading-[0.95] sm:text-5xl">Building the rooms people remember.</h2>
          </div>
          <div>
            <p className="font-body text-base leading-relaxed text-white/80">
              {DJEZE.legalName}, known as DJEZE, is the founder of LoveNRnB and Fifty Hospitality. He creates entertainment experiences across nightlife, live music, festivals and cultural programming, and plays the records himself.
            </p>
            <dl className="mt-8 grid grid-cols-3 gap-6">
              {DJEZE.stats.map((s) => (
                <div key={s.label}>
                  <dt className="font-body text-[11px] uppercase tracking-[0.1em] text-white/50 sm:tracking-[0.2em]">{s.label}</dt>
                  <dd className="mt-1 font-display text-5xl font-black">{s.value}</dd>
                </div>
              ))}
            </dl>
            <p className="mt-6 font-body text-xs uppercase tracking-[0.2em] text-white/70">{DJEZE.accomplishments.join(' · ')}</p>
            <Link href="/djeze/about" className="mt-8 inline-block font-body text-xs uppercase tracking-[0.2em] underline underline-offset-4">More about DJEZE</Link>
          </div>
        </div>
      </section>

      {/* 5–6. Ventures */}
      <section className="border-t border-white/10 px-5 py-16">
        <div className="mx-auto max-w-6xl">
          <h2 className="mb-8 font-display text-4xl font-black uppercase">Brands &amp; ventures</h2>
          <div className="grid gap-px bg-white/10 sm:grid-cols-2 lg:grid-cols-5">
            {DJEZE.ventures.map((v) => {
              const body = (
                <div className="h-full bg-black p-5 transition-colors hover:bg-zinc-950">
                  <p className="font-display text-xl font-black uppercase">{v.name}</p>
                  <p className="mt-2 font-body text-sm text-white/60">{v.blurb}</p>
                </div>
              )
              return v.href ? <a key={v.name} href={v.href}>{body}</a> : <div key={v.name}>{body}</div>
            })}
          </div>
        </div>
      </section>

      {/* 7. Music */}
      <section className="border-t border-white/10 px-5 py-16">
        <div className="mx-auto flex max-w-6xl flex-wrap items-end justify-between gap-6">
          <div>
            <h2 className="font-display text-4xl font-black uppercase">Music &amp; mixes</h2>
            <p className="mt-2 font-body text-sm text-white/60">DJ sets, sessions and mixes.</p>
          </div>
          <Link href="/djeze/music" className="border border-white/40 px-6 py-3 font-body text-xs font-bold uppercase tracking-[0.2em]">Listen</Link>
        </div>
      </section>

      {/* 8. Booking */}
      <section className="border-t border-white/10 px-5 py-16">
        <div className="mx-auto max-w-6xl">
          <h2 className="font-display text-4xl font-black uppercase sm:text-6xl">Bookings &amp; partnerships</h2>
          <p className="mt-3 max-w-xl font-body text-sm text-white/60">DJ bookings, brand partnerships and event collaborations.</p>
          <a href={`mailto:${DJEZE.bookingEmail}?subject=Booking%20inquiry`} className="mt-6 inline-block bg-white px-6 py-3 font-body text-xs font-bold uppercase tracking-[0.2em] text-black">Send an inquiry</a>
        </div>
      </section>

      {/* 9. Subscribe */}
      <DjezeSubscribe />

      {/* 10. Social */}
      <section className="px-5 py-12 text-center">
        <a href={DJEZE.instagram} target="_blank" rel="noopener noreferrer" className="font-display text-2xl font-black uppercase hover:text-[#CC0000]">@djeze__ on Instagram</a>
      </section>
    </>
  )
}
