import type { Metadata } from 'next'
import Link from 'next/link'
import { Navigation } from '@/components/Navigation'
import { Footer } from '@/components/Footer'
import { AnimatedSection } from '@/components/ui/AnimatedSection'
import { calendarMonths } from '@/lib/calendar'
import { listPublicEvents, type PublicEvent } from '@/lib/tickets/catalog'

export const metadata: Metadata = {
  title: 'Calendar — LoveNRnB',
  description: 'Every upcoming LoveNRnB date in one place: city, venue, time and tickets.',
}

// Read at request time. The event list itself is cached for 30 seconds, the same as /e pages,
// so anything added or edited in admin shows up within a minute.
export const dynamic = 'force-dynamic'

export default async function CalendarPage() {
  let events: PublicEvent[] = []
  try {
    events = await listPublicEvents()
  } catch (error) {
    console.error(JSON.stringify({ level: 'error', msg: 'calendar_events_failed', error: error instanceof Error ? error.message.slice(0, 160) : 'unknown' }))
  }
  const months = calendarMonths(events, new Date())

  return (
    <>
      <Navigation />
      <main className="bg-black min-h-screen pt-20">
        <section className="bg-black">
          <div
            className="relative overflow-hidden"
            style={{
              background: `radial-gradient(ellipse 80% 60% at 50% 50%, rgba(204,0,0,0.15) 0%, rgba(140,0,0,0.06) 45%, transparent 70%), #000`,
            }}
          >
            <AnimatedSection className="container mx-auto px-6 py-16 lg:py-24">
              <p className="font-body text-2xs text-gold uppercase tracking-[0.3em] mb-6">Calendar</p>
              <h1
                className="font-display font-black uppercase text-white leading-none mb-6"
                style={{ fontSize: 'clamp(3rem, 9vw, 7rem)', letterSpacing: '-0.03em' }}
              >
                Upcoming<br />Dates
              </h1>
              <p className="font-body text-base lg:text-lg text-white/50 max-w-xl leading-relaxed">
                Every LoveNRnB night, soonest first.
              </p>
            </AnimatedSection>
          </div>
          <div className="w-full h-px bg-white/10" />
        </section>

        <section className="bg-black">
          <div className="container mx-auto px-6 py-12 lg:py-16 max-w-4xl">
            {months.length === 0 ? (
              <div className="border border-white/10 p-10 text-center">
                <p className="font-display font-black uppercase text-white text-2xl mb-2">No upcoming dates yet</p>
                <p className="font-body text-sm text-white/50 mb-6">New dates are announced all the time. Check back soon.</p>
                <Link href="/events" className="font-body text-xs uppercase tracking-[0.2em] text-gold hover:text-white transition-colors">
                  See all events →
                </Link>
              </div>
            ) : (
              months.map((month) => (
                <div key={month.key} className="mb-12 last:mb-0">
                  <h2 className="font-display font-black uppercase text-gold text-2xl lg:text-3xl tracking-tight mb-4 pb-3 border-b border-gold/30">
                    {month.label}
                  </h2>
                  <ul className="divide-y divide-white/10">
                    {month.rows.map((row) => (
                      <li key={row.slug} className="py-5 flex flex-col gap-4 md:flex-row md:items-center md:gap-6">
                        <div className="flex items-baseline gap-3 md:w-32 md:flex-shrink-0">
                          <span className="font-display font-black uppercase text-white text-2xl leading-none">{row.dateLabel}</span>
                          <span className="font-body text-xs uppercase tracking-[0.2em] text-white/40">{row.weekday}</span>
                        </div>
                        <div className="min-w-0 md:flex-1">
                          <p className="font-body text-2xs uppercase tracking-[0.25em] text-gold/70 mb-1">{row.brandLabel}</p>
                          <p className="font-display font-black uppercase text-white text-xl leading-tight">{row.title}</p>
                        </div>
                        <div className="min-w-0 md:w-56 md:flex-shrink-0">
                          <p className="font-body text-sm text-white">{row.location}</p>
                          <p className="font-body text-xs text-white/50">
                            {row.venueName}
                            {row.timeLabel ? ` · ${row.timeLabel}` : ''}
                          </p>
                        </div>
                        {row.external ? (
                          <a
                            href={row.href}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center justify-center px-8 font-body text-xs font-bold uppercase tracking-[0.2em] text-white bg-[#CC0000] hover:bg-[#a80000] transition-colors duration-200 md:flex-shrink-0"
                            style={{ height: '44px' }}
                          >
                            {row.actionLabel}
                          </a>
                        ) : (
                          <Link
                            href={row.href}
                            className="inline-flex items-center justify-center px-8 font-body text-xs font-bold uppercase tracking-[0.2em] text-white bg-[#CC0000] hover:bg-[#a80000] transition-colors duration-200 md:flex-shrink-0"
                            style={{ height: '44px' }}
                          >
                            {row.actionLabel}
                          </Link>
                        )}
                      </li>
                    ))}
                  </ul>
                </div>
              ))
            )}
          </div>
        </section>
      </main>
      <Footer />
    </>
  )
}
