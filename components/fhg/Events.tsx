'use client'

import { useMemo, useState } from 'react'
import type { FridaySummary, SiteEvent } from '@/lib/fhg/events'
import { FLink, TicketLink, TrackView } from './base'
import { Pick } from './Gallery'
import { Cover } from './Pic'

const badge = 'absolute left-0 top-0 bg-black px-3 py-2 font-body text-sm font-semibold'

export function EventCard({ e }: { e: SiteEvent }) {
  const sold = e.status === 'sold_out'
  return (
    <article className="flex flex-col">
      <a href={e.href} tabIndex={-1} aria-hidden className="fhg-zoom relative block aspect-[4/5] overflow-hidden bg-[#121214]">
        {e.image ? <Cover src={e.image} alt="" sizes="(min-width: 1280px) 30vw, (min-width: 640px) 48vw, 100vw" /> : <span className="fhg-d fhg-md absolute inset-x-5 bottom-5">{e.name}</span>}
        {sold ? <span className={badge}>Sold Out</span> : null}
      </a>
      <div className="flex flex-1 flex-col pt-5">
        <p className="font-body text-base text-white/75"><time dateTime={e.startsAt}>{e.day}, {e.time}</time></p>
        <h3 className="fhg-d fhg-md mt-2">{e.name}</h3>
        <p className="mt-3 font-body text-base text-white/75">{e.venue}, {e.city}, {e.state}</p>
        <p className="mt-1 font-body text-base text-white/75">{e.hostedBy}</p>
        <div className="mt-auto flex items-center justify-between gap-4 pt-6">
          <p className="font-body text-base text-white/75">{e.note}</p>
          {sold ? <span className="inline-flex min-h-12 items-center border border-white/30 px-6 font-body text-sm font-semibold text-white/60">Sold Out</span>
            : <TicketLink href={e.href} slug={e.slug} brand={e.hostedBy.replace(/^Hosted by /, '')} className="inline-flex min-h-12 items-center bg-white px-6 font-body text-sm font-semibold text-black transition-colors hover:bg-[#F3062D] hover:text-white">{e.cta}</TicketLink>}
        </div>
      </div>
    </article>
  )
}

/** The whole weekly series in one card. */
export function FridaysCard({ f, image }: { f: FridaySummary; image: string }) {
  return (
    <article className="flex flex-col">
      <FLink href="/brands/fifty-fridays" tabIndex={-1} aria-hidden className="fhg-zoom relative block aspect-[4/5] overflow-hidden bg-[#121214]"><Cover src={image} alt="" sizes="(min-width: 1280px) 30vw, (min-width: 640px) 48vw, 100vw" /><span className={badge}>Every Friday</span></FLink>
      <div className="flex flex-1 flex-col pt-5">
        <p className="font-body text-base text-white/75">{f.next ? <>Next: <time dateTime={f.next.date}>{f.next.label}</time></> : 'Weekly'}</p>
        <h3 className="fhg-d fhg-md mt-2">5IFTY Fridays</h3>
        <p className="mt-3 font-body text-base text-white/75">{f.venue}, {f.city}, TX</p>
        <p className="mt-1 font-body text-base text-white/75">Hosted by 5IFTY Fridays</p>
        <div className="mt-auto flex items-center justify-between gap-4 pt-6">
          <p className="font-body text-base text-white/75">RSVP and sections</p>
          <FLink href="/brands/fifty-fridays" className="inline-flex min-h-12 items-center bg-white px-6 font-body text-sm font-semibold text-black transition-colors hover:bg-[#F3062D] hover:text-white">View Fridays</FLink>
        </div>
      </div>
    </article>
  )
}

/** Upcoming events with filters. Fridays count as one entry, whatever the filters. */
export function EventBrowser({ events, fridays, fridaysImage, brands, limit }: { events: SiteEvent[]; fridays: FridaySummary | null; fridaysImage: string; brands: { slug: string; name: string }[]; limit?: number }) {
  const [brand, setBrand] = useState(''), [city, setCity] = useState(''), [month, setMonth] = useState('')
  const cities = useMemo(() => [...new Set([...events.map((e) => e.city), ...(fridays ? [fridays.city] : [])])].sort(), [events, fridays])
  const months = useMemo(() => [...new Map(events.map((e) => [e.month, e.monthLabel]))], [events])
  const owners = brands.filter((b) => events.some((e) => (e.owners as string[]).includes(b.slug)) || (fridays && b.slug === 'fifty-fridays'))
  const found = events.filter((e) => (!brand || (e.owners as string[]).includes(brand)) && (!city || e.city === city) && (!month || e.month === month))
  const showFridays = fridays && (!brand || brand === 'fifty-fridays') && (!city || city === fridays.city) && (!month || fridays.dates.some((d) => d.date.startsWith(month)))
  const filtered = !!(brand || city || month)
  const list = limit && !filtered ? found.slice(0, showFridays ? limit - 1 : limit) : found
  const count = found.length + (showFridays ? 1 : 0)
  // After the second event, so the card is seen without leading the list.
  const at = Math.min(2, list.length)
  return (
    <div>
      <TrackView metric="event_view" id={limit ? 'home' : 'events'} />
      {events.length + (fridays ? 1 : 0) > 1 ? (
        <div className="mb-10 grid grid-cols-2 gap-x-6 gap-y-4 lg:flex lg:items-end">
          <Pick label="Brand" all="All Events" value={brand} onChange={setBrand} options={owners.map((b) => [b.slug, b.name])} />
          <Pick label="City" all="All cities" value={city} onChange={setCity} options={cities.map((c) => [c, c])} />
          <Pick label="Month" all="All months" value={month} onChange={setMonth} options={months} />
          <p aria-live="polite" className="self-end pb-3 font-body text-sm text-white/60 lg:ml-auto">{count} {count === 1 ? 'experience' : 'experiences'}{filtered ? <button type="button" onClick={() => { setBrand(''); setCity(''); setMonth('') }} className="fhg-line ml-4 text-white">Clear filters</button> : null}</p>
        </div>
      ) : null}
      {count === 0 ? <p className="border-t border-white/20 py-12 font-body text-lg text-white/70">{filtered ? 'Nothing matches these filters.' : <>New dates are being finalized. <FLink href="/#newsletter" className="fhg-line text-white">Join the list</FLink> to hear first.</>}</p> : (
        <div className="grid gap-x-[clamp(1rem,2vw,2rem)] gap-y-14 sm:grid-cols-2 xl:grid-cols-3">
          {list.slice(0, at).map((e) => <EventCard key={e.id} e={e} />)}
          {showFridays ? <FridaysCard f={fridays} image={fridaysImage} /> : null}
          {list.slice(at).map((e) => <EventCard key={e.id} e={e} />)}
        </div>
      )}
    </div>
  )
}
