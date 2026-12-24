'use client'

import { useState } from 'react'
import type { FridaySummary, SiteEvent } from '@/lib/fhg/events'
import { FLink, TicketLink } from './base'

type Entry = { key: string; date: string; name: string; line: string; cta: string; href: string; slug: string; brand: string; own: boolean }
const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']
const utc = (ym: string, day = 1) => new Date(Date.UTC(+ym.slice(0, 4), +ym.slice(5, 7) - 1, day))
const label = (ym: string) => utc(ym).toLocaleDateString('en-US', { month: 'long', year: 'numeric', timeZone: 'UTC' })
const shift = (ym: string, by: number) => new Date(Date.UTC(+ym.slice(0, 4), +ym.slice(5, 7) - 1 + by, 1)).toISOString().slice(0, 7)

/** Month view of every published date. The weekly Fridays series is marked once, on its next open night. */
export function MonthCalendar({ events, fridays, today }: { events: SiteEvent[]; fridays: FridaySummary | null; today: string }) {
  const entries: Entry[] = [
    ...events.map((e) => ({ key: e.id, date: e.date, name: e.name, line: `${e.time} · ${e.venue}, ${e.city}`, cta: e.cta, href: e.href, slug: e.slug, brand: e.hostedBy.replace(/^Hosted by /, ''), own: false })),
    ...(fridays?.next ? [{ key: 'fridays', date: fridays.next.date, name: '5IFTY Fridays', line: `Every Friday · ${fridays.venue}, ${fridays.city}`, cta: 'View Fridays', href: '/brands/fifty-fridays', slug: 'fiftyfridays', brand: '5IFTY Fridays', own: true }] : []),
  ].sort((a, b) => a.date.localeCompare(b.date))
  const thisMonth = today.slice(0, 7)
  const first = entries[0]?.date.slice(0, 7) ?? thisMonth
  const last = entries[entries.length - 1]?.date.slice(0, 7) ?? thisMonth
  const [month, setMonth] = useState(first > thisMonth ? first : thisMonth)
  const min = first < thisMonth ? first : thisMonth
  const mine = entries.filter((e) => e.date.startsWith(month))
  const lead = utc(month).getUTCDay(), length = new Date(Date.UTC(+month.slice(0, 4), +month.slice(5, 7), 0)).getUTCDate()
  const cells = Array.from({ length: Math.ceil((lead + length) / 7) * 7 }, (_, i) => (i >= lead && i < lead + length ? i - lead + 1 : null))
  const go = (e: Entry, className: string, children: React.ReactNode) => e.own ? <FLink href={e.href} className={className}>{children}</FLink> : <TicketLink href={e.href} slug={e.slug} brand={e.brand} className={className}>{children}</TicketLink>
  const arrow = 'min-h-12 border border-white/30 px-5 font-body text-sm font-semibold transition-colors hover:bg-white hover:text-black disabled:pointer-events-none disabled:opacity-30'
  return (
    <section aria-label="Month view">
      <div className="mb-8 flex flex-wrap items-center justify-between gap-4">
        <h2 aria-live="polite" className="fhg-d fhg-md">{label(month)}</h2>
        <div className="flex gap-2">
          <button type="button" disabled={month <= min} onClick={() => setMonth(shift(month, -1))} className={arrow}>Previous</button>
          <button type="button" disabled={month >= last} onClick={() => setMonth(shift(month, 1))} className={arrow}>Next month</button>
        </div>
      </div>
      <div className="hidden md:block">
        <div aria-hidden className="grid grid-cols-7 border-b border-white/20 pb-3 font-body text-sm text-white/65">{DAYS.map((d) => <span key={d} className="px-3">{d}</span>)}</div>
        <ol className="grid grid-cols-7 border-l border-white/15">
          {cells.map((d, i) => {
            const date = d ? `${month}-${String(d).padStart(2, '0')}` : ''
            const list = d ? mine.filter((e) => e.date === date) : []
            return (
              <li key={i} aria-hidden={d ? undefined : true} className={`min-h-28 min-w-0 border-b border-r border-white/15 p-2 lg:min-h-36 ${d ? '' : 'bg-white/[0.02]'}`}>
                {d ? <time dateTime={date} aria-current={date === today ? 'date' : undefined} className={`inline-block px-1 font-body text-sm ${date === today ? 'bg-white font-semibold text-black' : list.length ? 'text-white' : 'text-white/55'}`}>{d}</time> : null}
                {list.map((e) => <div key={e.key} className="mt-2">{go(e, 'block bg-[#F3062D] p-2 font-body text-[13px] font-semibold leading-snug text-white transition-colors hover:bg-white hover:text-black [overflow-wrap:anywhere]', e.name)}</div>)}
              </li>
            )
          })}
        </ol>
      </div>
      <ul className="border-t border-white/20 md:hidden">
        {mine.map((e) => (
          <li key={e.key} className="grid grid-cols-[3.5rem_1fr] gap-4 border-b border-white/20 py-5">
            <time dateTime={e.date} className="font-body text-sm text-white/70"><span className="fhg-d block text-3xl text-white">{+e.date.slice(8)}</span>{DAYS[utc(e.date.slice(0, 7), +e.date.slice(8)).getUTCDay()]}</time>
            <div className="min-w-0"><h3 className="font-body text-lg font-semibold">{e.name}</h3><p className="mt-1 font-body text-[15px] text-white/75">{e.line}</p><p className="mt-3">{go(e, 'fhg-line font-body text-[15px] font-semibold', e.cta)}</p></div>
          </li>
        ))}
      </ul>
      {mine.length ? null : <p className="border-b border-white/20 py-8 font-body text-lg text-white/70">No dates announced for {label(month)} yet.</p>}
    </section>
  )
}
