import type { CalendarMonthList } from '@/lib/fhg/events'
import { TicketLink } from './base'

const button = 'inline-flex min-h-12 items-center justify-center px-6 font-body text-sm font-semibold md:w-40 md:shrink-0'

/** Every upcoming date, month by month, laid out like lovenrnb.com/calendar. */
export function CalendarList({ months }: { months: CalendarMonthList[] }) {
  return months.map((m) => (
    <section key={m.key} aria-labelledby={`m-${m.key}`} className="mb-16 last:mb-0">
      <h2 id={`m-${m.key}`} className="fhg-d fhg-md border-b border-white/40 pb-4">{m.label}</h2>
      <ul className="divide-y divide-white/15">
        {m.rows.map((r) => (
          <li key={r.key} className="flex flex-col gap-4 py-6 md:flex-row md:items-center md:gap-8">
            <p className="flex items-baseline gap-3 md:w-44 md:shrink-0"><span className="fhg-d whitespace-nowrap text-2xl">{r.date}</span><span className="font-body text-sm text-white/65">{r.weekday}</span></p>
            <div className="min-w-0 md:flex-1"><p className="font-body text-sm text-white/65">{r.brand}</p><h3 className="fhg-d mt-1 text-2xl [overflow-wrap:anywhere]">{r.title}</h3></div>
            <div className="min-w-0 md:w-60 md:shrink-0"><p className="font-body text-base">{r.location}</p><p className="font-body text-sm text-white/65">{r.venue}</p></div>
            {r.soldOut ? <span className={`${button} border border-white/30 text-white/60`}>{r.cta}</span>
              : <TicketLink href={r.href} slug={r.slug} brand={r.brand} external={r.external} className={`${button} bg-white text-black transition-colors hover:bg-[#F3062D] hover:text-white`}>{r.cta}<span className="sr-only">: {r.title}, {r.date}</span></TicketLink>}
          </li>
        ))}
      </ul>
    </section>
  ))
}
