import Image from 'next/image'
import Link from 'next/link'
import { DjezeEventCard } from '@/components/djeze/EventCard'
import { DjezeSubscribe } from '@/components/djeze/Subscribe'
import { FIFTY, thisWeekend } from '@/lib/brands/fifty'
import { loadExperience } from '@/lib/fiftyfridays/store'
import { loadFiftyPageData } from '@/lib/brands/fifty-data'

export const revalidate = 60
export const metadata = { title: { absolute: 'Fifty Hospitality — Nightlife, Hip-Hop, VIP Sections' } }

const cta = 'inline-block px-6 py-3 font-body text-xs font-bold uppercase tracking-[0.22em]'

export default async function FiftyHome() {
  const { events } = await loadFiftyPageData()
  const fridaysLive = (await loadExperience().catch(() => null))?.status === 'live'
  const [featured, ...rest] = events
  const weekend = thisWeekend(events).filter((e) => e.id !== featured?.id)
  const upcoming = rest.filter((e) => !weekend.includes(e)).slice(0, 6)

  return (
    <>
      <section className="relative isolate overflow-hidden px-5 pb-16 pt-20">
        {featured?.heroImageUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={featured.heroImageUrl} alt="" className="absolute inset-0 -z-10 h-full w-full object-cover opacity-30 blur-[2px]" />
        ) : null}
        <div className="absolute inset-0 -z-10 bg-gradient-to-b from-black/40 via-black/70 to-black" />
        <div className="mx-auto max-w-6xl">
          <Image src={FIFTY.logo} alt="5IFTY Hospitality Group" width={1400} height={770} priority className="h-auto w-full max-w-md" />
          <h1 className="mt-10 max-w-3xl font-display text-4xl font-black uppercase leading-[0.9] sm:text-6xl">{FIFTY.tagline}</h1>
          <div className="mt-8 flex flex-wrap gap-3">
            <Link href="/fiftyhospitality/events" className={`${cta} bg-[#F3062D] text-white`}>Get Tickets</Link>
            <Link href="/fiftyhospitality/vip" className={`${cta} border border-white/40`}>Reserve a Section</Link>
            <Link href="/fiftyhospitality/guestlist" className={`${cta} border border-white/40`}>Join Guestlist</Link>
          </div>
        </div>
      </section>

      {featured ? (
        <section className="px-5 pb-14">
          <div className="mx-auto max-w-6xl">
            <p className="mb-4 font-body text-[11px] uppercase tracking-[0.3em] text-white/50">Featured</p>
            <DjezeEventCard event={featured} featured source="fiftyhospitality" />
          </div>
        </section>
      ) : null}

      {fridaysLive ? (
        <section className="px-5 pb-14">
          <a href="https://www.lovenrnb.com/fiftyfridays" className="group mx-auto grid max-w-6xl items-center gap-8 border border-white/25 p-8 hover:border-white md:grid-cols-2">
            <Image src="/images/brands/5ifty-fridays-logo.png" alt="5IFTY FRIDAYS" width={1130} height={685} className="h-auto w-full max-w-sm" />
            <div>
              <h2 className="font-display text-4xl font-black uppercase leading-none">Every Friday at Supreme</h2>
              <p className="mt-3 font-body text-sm text-white/75">Ladies RSVP, section reservations and birthday sections.</p>
              <span className={`${cta} mt-6 bg-white text-black`}>Book a Friday</span>
            </div>
          </a>
        </section>
      ) : null}

      {weekend.length > 0 ? (
        <section className="px-5 pb-14">
          <div className="mx-auto max-w-6xl">
            <h2 className="mb-6 font-display text-4xl font-black uppercase">This weekend</h2>
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{weekend.map((e) => <DjezeEventCard key={e.id} event={e} source="fiftyhospitality" />)}</div>
          </div>
        </section>
      ) : null}

      <section className="px-5 pb-14">
        <div className="mx-auto max-w-6xl">
          <div className="mb-6 flex items-end justify-between">
            <h2 className="font-display text-4xl font-black uppercase">Upcoming</h2>
            <Link href="/fiftyhospitality/events" className="font-body text-[11px] uppercase tracking-[0.2em] text-white/60 hover:text-white">All events</Link>
          </div>
          {upcoming.length > 0 ? (
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{upcoming.map((e) => <DjezeEventCard key={e.id} event={e} source="fiftyhospitality" />)}</div>
          ) : (
            <p className="font-body text-sm text-white/50">{featured ? 'More nights are being announced.' : 'New nights are announced here first. Join the list below.'}</p>
          )}
        </div>
      </section>

      <section className="border-y border-[#F3062D]/20 px-5 py-16">
        <div className="mx-auto grid max-w-6xl gap-10 md:grid-cols-2">
          <div>
            <h2 className="font-display text-4xl font-black uppercase">VIP sections</h2>
            <p className="mt-3 font-body text-sm text-white/65">Sections and tables with bottle service. Reservation fee and bottle minimum shown up front.</p>
            <Link href="/fiftyhospitality/vip" className={`${cta} mt-6 bg-[#F3062D] text-white`}>Reserve a Section</Link>
          </div>
          <div>
            <h2 className="font-display text-4xl font-black uppercase">Birthdays &amp; occasions</h2>
            <p className="mt-3 font-body text-sm text-white/65">Birthdays, anniversaries and celebrations. Ask about reservation fee waivers for your birthday.</p>
            <Link href="/fiftyhospitality/vip?occasion=birthday" className={`${cta} mt-6 border border-white/40`}>Celebrate With Us</Link>
          </div>
        </div>
      </section>

      <section className="px-5 py-14">
        <div className="mx-auto flex max-w-6xl flex-wrap items-end justify-between gap-6">
          <div>
            <h2 className="font-display text-4xl font-black uppercase">Recaps</h2>
            <p className="mt-2 font-body text-sm text-white/60">Photos and video from recent nights.</p>
          </div>
          <Link href="/fiftyhospitality/recaps" className={`${cta} border border-white/40`}>See recaps</Link>
        </div>
      </section>

      <DjezeSubscribe title="Get on the list" note="Weekly lineups, guestlist openings and section drops. Text and email." brand="fifty" brandName="Fifty Hospitality" />

      <section className="px-5 py-14">
        <div className="mx-auto max-w-6xl text-center">
          <h2 className="font-display text-3xl font-black uppercase">Work the night with us</h2>
          <p className="mt-2 font-body text-sm text-white/60">Promoters, hosts, photographers, street team.</p>
          <Link href="/fiftyhospitality/join" className={`${cta} mt-6 border border-[#F3062D] text-[#F3062D]`}>Join Our Team</Link>
        </div>
      </section>
    </>
  )
}
