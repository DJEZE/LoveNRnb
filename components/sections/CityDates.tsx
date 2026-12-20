import Link from 'next/link'
import { AnimatedSection } from '@/components/ui/AnimatedSection'
import { cityDates } from '@/lib/calendar'
import { listPublicEvents, type PublicEvent } from '@/lib/tickets/catalog'

/**
 * Every upcoming date in a city, always in date order. It reads the same live catalog as the calendar, so an
 * event published in admin for this city appears here by itself, and a date announced without tickets links to Laylo.
 * Hidden when the city has nothing coming up.
 */
export async function CityDates({ city }: { city: string }) {
  let events: PublicEvent[] = []
  try {
    events = await listPublicEvents()
  } catch (error) {
    console.error(JSON.stringify({ level: 'error', msg: 'city_dates_failed', city, error: error instanceof Error ? error.message.slice(0, 160) : 'unknown' }))
  }
  const rows = cityDates(events, new Date(), city)
  if (rows.length === 0) return null

  const buttonClass = 'inline-flex items-center justify-center px-8 font-body text-xs font-bold uppercase tracking-[0.2em] text-white bg-[#CC0000] hover:bg-[#a80000] transition-colors duration-200 md:flex-shrink-0'
  return (
    <section className="bg-black border-t border-white/10" aria-labelledby={`dates-${city}`}>
      <div className="container mx-auto px-6 py-14 lg:py-16 max-w-4xl">
        <AnimatedSection>
          <p className="font-body text-2xs text-gold uppercase tracking-[0.3em] mb-3">All Dates</p>
          <h2
            id={`dates-${city}`}
            className="font-display font-black uppercase text-white leading-none mb-8"
            style={{ fontSize: 'clamp(2rem, 5vw, 3.5rem)', letterSpacing: '-0.03em' }}
          >
            {city} Dates
          </h2>
        </AnimatedSection>
        <ul className="divide-y divide-white/10 border-y border-white/10">
          {rows.map((row) => (
            <li key={row.slug} className="py-5 flex flex-col gap-4 md:flex-row md:items-center md:gap-6">
              <div className="flex items-baseline gap-3 md:w-32 md:flex-shrink-0">
                <span className="font-display font-black uppercase text-white text-2xl leading-none">{row.dateLabel}</span>
                <span className="font-body text-xs uppercase tracking-[0.2em] text-white/40">{row.weekday}</span>
              </div>
              <div className="min-w-0 md:flex-1">
                <p className="font-body text-2xs uppercase tracking-[0.25em] text-gold/70 mb-1">{row.brandLabel}</p>
                <p className="font-display font-black uppercase text-white text-xl leading-tight">{row.title}</p>
                <p className="font-body text-xs text-white/50 mt-1">{row.venueName}{row.timeLabel ? ` · ${row.timeLabel}` : ''}</p>
              </div>
              {row.external ? (
                <a href={row.href} target="_blank" rel="noopener noreferrer" className={buttonClass} style={{ height: '44px' }}>{row.actionLabel}</a>
              ) : (
                <Link href={row.href} className={buttonClass} style={{ height: '44px' }}>{row.actionLabel}</Link>
              )}
            </li>
          ))}
        </ul>
      </div>
    </section>
  )
}
