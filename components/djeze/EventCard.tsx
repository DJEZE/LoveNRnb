import { EventHost } from '@/components/event/EventHost'
import { ticketUrl } from '@/lib/brands/djeze'
import { displayHosts } from '@/lib/hosts/label'
import type { PublicEvent } from '@/lib/tickets/catalog'
import { publicFromCents } from '@/lib/tickets/offer'

function when(e: PublicEvent) {
  const d = new Date(e.startsAt)
  const tz = e.venue.timezone
  return {
    day: new Intl.DateTimeFormat('en-US', { timeZone: tz, weekday: 'short', month: 'short', day: 'numeric' }).format(d),
    time: new Intl.DateTimeFormat('en-US', { timeZone: tz, hour: 'numeric', minute: '2-digit' }).format(d),
  }
}

export function availability(e: PublicEvent): { label: string; soldOut: boolean; from: number | null } {
  if (e.salesMode !== 'onsale') return { label: 'Tickets soon', soldOut: false, from: null }
  const onSale = e.tiers.filter((t) => t.onSale)
  if (onSale.length === 0) {
    const soldOut = e.tiers.length > 0 && e.tiers.every((t) => t.reason === 'Sold out')
    return { label: soldOut ? 'Sold out' : 'Tickets soon', soldOut, from: null }
  }
  return { label: 'On sale', soldOut: false, from: publicFromCents(e.tiers) }
}

/** One event: artwork, title, date, venue, city, Hosted by, starting price, availability, Get Tickets. */
export function DjezeEventCard({ event, source = 'djeze', featured = false }: { event: PublicEvent; source?: string; featured?: boolean }) {
  const w = when(event)
  const a = availability(event)
  const img = event.heroImageUrl
  return (
    <article className={`group grid overflow-hidden border border-white/10 bg-zinc-950 ${featured ? 'md:grid-cols-2' : ''}`}>
      <div className={`relative bg-zinc-900 ${featured ? 'aspect-[4/5] md:aspect-auto md:min-h-[28rem]' : 'aspect-[4/5]'}`}>
        {img ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={img} alt={`${event.name} artwork`} loading={featured ? 'eager' : 'lazy'} className="absolute inset-0 h-full w-full object-cover transition-transform duration-700 group-hover:scale-[1.03]" />
        ) : (
          <div className="absolute inset-0 flex items-end p-5">
            <p className="font-display text-4xl font-black uppercase leading-none">{event.name}</p>
          </div>
        )}
      </div>
      <div className="flex flex-col justify-between gap-5 p-5">
        <div>
          <p className="font-body text-[11px] uppercase tracking-[0.22em] text-white/50">{w.day} · {w.time}</p>
          <h3 className={`mt-2 font-display font-black uppercase leading-[0.95] ${featured ? 'text-4xl sm:text-5xl' : 'text-2xl'}`}>{event.name}</h3>
          <p className="mt-3 font-body text-sm text-white">{event.venue.name}</p>
          <p className="font-body text-sm text-white/60">{event.venue.city}, {event.venue.state} · {event.agePolicy}</p>
          <EventHost hosts={displayHosts(event.hosts, event.brand)} variant="line" className="mt-3" />
        </div>
        <div className="flex items-center justify-between gap-3">
          <p className="font-body text-xs text-white/60">
            {a.from != null && a.from > 0 ? `From $${(a.from / 100).toFixed(2)}` : a.from === 0 ? 'Free tickets available' : a.label}
          </p>
          {a.soldOut ? (
            <span className="border border-white/20 px-5 py-3 font-body text-xs font-bold uppercase tracking-[0.2em] text-white/50">Sold out</span>
          ) : (
            <a href={ticketUrl(event.slug, source)} className="bg-white px-5 py-3 font-body text-xs font-bold uppercase tracking-[0.2em] text-black hover:bg-[#CC0000] hover:text-white">
              Get Tickets
            </a>
          )}
        </div>
        <p className="font-body text-[10px] uppercase tracking-[0.2em] text-white/30">Powered by LoveNRnB</p>
      </div>
    </article>
  )
}
