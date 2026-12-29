import Image from 'next/image'
import Link from 'next/link'
import { AnimatedSection } from '@/components/ui/AnimatedSection'
import { isUpcoming } from '@/lib/calendar'
import { canOptimizeImage, webImageSrc } from '@/lib/tickets/event-images'
import { listPublicEvents, type PublicEvent } from '@/lib/tickets/catalog'

function dayKey(event: PublicEvent): string {
  const zone = event.venue.timezone || 'America/Chicago'
  return new Intl.DateTimeFormat('en-CA', { year: 'numeric', month: '2-digit', day: '2-digit', timeZone: zone }).format(new Date(event.startsAt))
}

function when(event: PublicEvent): { date: string; time: string; place: string } {
  const zone = event.venue.timezone || 'America/Chicago'
  const start = new Date(event.startsAt)
  const date = new Intl.DateTimeFormat('en-US', { weekday: 'short', month: 'short', day: 'numeric', timeZone: zone }).format(start)
  const time = new Intl.DateTimeFormat('en-US', { hour: 'numeric', minute: '2-digit', timeZone: zone }).format(start).replace(':00', '')
  return { date, time, place: [event.venue.city, event.venue.state].filter(Boolean).join(', ') }
}

/**
 * Live upcoming events on the home page, straight from the event catalog, so a newly published event
 * (like Beyoncé vs. Rihanna) appears here by itself. Nothing is hardcoded. Hidden when there are none.
 */
export async function UpcomingEvents({
  city,
  excludeDays = [],
  heading = 'Upcoming Shows',
  limit = 6,
  eagerFirst = false,
}: {
  /** Only events whose venue is in this city (case-insensitive). Omit for every city. */
  city?: string
  /** YYYY-MM-DD days (venue time) already shown by hand on the page, so they do not appear twice. */
  excludeDays?: string[]
  heading?: string
  limit?: number
  /** Load the first photo right away. For pages where this list is near the top. */
  eagerFirst?: boolean
} = {}) {
  let events: PublicEvent[] = []
  try {
    events = await listPublicEvents()
  } catch (error) {
    console.error(JSON.stringify({ level: 'error', msg: 'home_events_failed', error: error instanceof Error ? error.message.slice(0, 160) : 'unknown' }))
  }
  const now = new Date()
  const upcoming = events
    .filter((event) => !event.isSample && isUpcoming(event, now))
    .filter((event) => !city || event.venue.city.trim().toLowerCase() === city.trim().toLowerCase())
    .filter((event) => !excludeDays.includes(dayKey(event)))
    .sort((a, b) => new Date(a.startsAt).getTime() - new Date(b.startsAt).getTime())
    .slice(0, limit)
  if (upcoming.length === 0) return null

  return (
    <section className="bg-black border-t border-white/10" aria-labelledby="upcoming-events-title">
      <div className="container mx-auto px-6 py-16 lg:py-20">
        <AnimatedSection>
          <p className="font-body text-2xs text-gold uppercase tracking-[0.3em] mb-4">Tickets On Sale</p>
          <h2
            id="upcoming-events-title"
            className="font-display font-black uppercase text-white leading-none mb-10"
            style={{ fontSize: 'clamp(2.2rem, 6vw, 4.5rem)', letterSpacing: '-0.03em' }}
          >
            {heading}
          </h2>
        </AnimatedSection>
        <ul className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {upcoming.map((event, index) => {
            const info = when(event)
            const photo = event.heroImageUrl ? webImageSrc(event.heroImageUrl) : null
            const eager = eagerFirst && index === 0
            const photoClass = 'object-cover opacity-50 transition-opacity duration-300 group-hover:opacity-70'
            return (
              <li key={event.id}>
                <Link
                  href={`/e/${event.slug}`}
                  className="group relative flex h-full min-h-[22rem] flex-col justify-end overflow-hidden border border-gold/40 bg-[#0a0a0a] p-6"
                  style={{ background: 'radial-gradient(ellipse 100% 70% at 50% 30%, rgba(204,0,0,0.18) 0%, rgba(140,0,0,0.06) 55%, transparent 80%), #0a0a0a' }}
                >
                  {!photo ? null : canOptimizeImage(photo) ? (
                    <Image src={photo} alt="" fill sizes="(min-width: 1024px) 33vw, (min-width: 640px) 50vw, 100vw" priority={eager} className={photoClass} />
                  ) : (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={photo} alt="" loading={eager ? 'eager' : 'lazy'} fetchPriority={eager ? 'high' : 'auto'} className={`absolute inset-0 h-full w-full ${photoClass}`} />
                  )}
                  <div className="absolute inset-0 bg-gradient-to-t from-black via-black/60 to-transparent" />
                  <div className="relative z-10">
                    <p className="font-body text-2xs text-gold uppercase tracking-[0.25em] mb-2">{info.date} · {info.time}</p>
                    <h3 className="font-display font-black uppercase text-white text-2xl leading-tight mb-1">{event.name}</h3>
                    <p className="font-body text-sm text-white/60 mb-5">{[event.venue.name, info.place].filter(Boolean).join(' · ')}</p>
                    <span className="inline-flex h-11 items-center justify-center bg-[#CC0000] px-8 font-body text-xs font-bold uppercase tracking-[0.2em] text-white group-hover:bg-[#a80000] transition-colors duration-200">
                      Get Tickets
                    </span>
                  </div>
                </Link>
              </li>
            )
          })}
        </ul>
        <div className="mt-8">
          <Link href="/calendar" className="font-body text-xs uppercase tracking-[0.2em] text-gold hover:text-white transition-colors">
            See the full calendar →
          </Link>
        </div>
      </div>
    </section>
  )
}
