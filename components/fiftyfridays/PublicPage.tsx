import Image from 'next/image'
import { EventViewPing } from '@/components/event/EventViewPing'
import { MetaViewContent } from '@/components/meta/MetaViewContent'
import { FHG_ORIGIN, TICKETS } from '@/lib/fhg/brands'
import { FF, FF_EVENT_PREFIX } from '@/lib/fiftyfridays/config'
import type { PublicFriday, PublicNight } from '@/lib/fiftyfridays/public'
import { metaBrandParams } from '@/lib/meta/brand-params'
import { formatCents } from '@/lib/tickets/money'
import { BookingDesk } from './BookingDesk'
import { PromoVideo } from './PromoVideo'

const cta = 'flex min-h-14 items-center justify-center whitespace-nowrap px-4 font-display text-2xl font-black uppercase tracking-wide'
const address = `${FF.venue.address}, ${FF.venue.city}, ${FF.venue.state} ${FF.venue.postalCode}`

export function FiftyFridaysPage({ fridays, night }: { fridays: PublicFriday[]; night: PublicNight | null }) {
  const faqs: [string, string][] = night ? [
    ...(night.rsvp && night.ladiesUntil ? [['How does the free RSVP work?', `RSVP for your Friday and bring the QR code we email you. It lets in one person, once, through ${night.ladiesUntil}. After that it stops working and entry needs a paid ticket.`] as [string, string]] : []),
    ['What does the section fee cover?', `The ${formatCents(night.sectionFeeCents, 'usd')} reservation fee holds your section and covers entry for up to ${night.sectionGuests} guests. It does not include bottles.`],
    ['What is a bottle minimum?', 'The number of bottles your section has to buy at the venue that night: 2, 3, 4 or 5, depending on the section. You pay the venue directly. Tax, gratuity and venue charges may be added.'],
    ...(night.celebration.enabled ? [['Can I get a section free for my birthday?', `For birthdays, anniversaries, graduations and other celebrations, the reservation fee is waived on selected 2 bottle sections. The 2 bottle minimum still applies.${night.celebration.approval ? ' Our team approves each request.' : ''}`] as [string, string]] : []),
    ['How old do I have to be?', '18 or older to enter and 21 or older to drink. Everyone needs a valid ID.'],
    ['Where do I find my tickets?', 'In your email, and in your LoveNRnB account and app under My Tickets if you use the same email.'],
  ] : []
  return (
    <div className="min-h-screen bg-black text-white">
      <nav aria-label="Fifty Hospitality Group" className="border-b border-white/20">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-6 px-5 py-3 font-body text-sm font-semibold">
          <a href={FHG_ORIGIN} aria-label="Fifty Hospitality Group home"><Image src={FF.parentLogo} alt="5IFTY Hospitality Group" width={900} height={495} className="h-11 w-auto" /></a>
          <div className="flex gap-6">
            <a href={`${FHG_ORIGIN}/brands`} className="py-3 underline-offset-4 hover:underline">Our Brands</a>
            <a href={`${FHG_ORIGIN}/calendar`} className="py-3 underline-offset-4 hover:underline">Calendar</a>
          </div>
        </div>
      </nav>
      <header className="mx-auto max-w-6xl px-5 pb-12 pt-10 sm:pt-14">
        {night ? <EventViewPing slug={FF_EVENT_PREFIX + night.date} /> : null}
        {night ? <MetaViewContent eventId={FF.id} eventName={FF.name} valueCents={night.sectionTotalCents} metaBrand={metaBrandParams({ hostName: FF.hostName, hostSlug: 'fifty-fridays', eventId: FF.id, eventName: FF.name, city: FF.venue.city, venue: FF.venue.name })} /> : null}
        <h1><Image src={FF.logo} alt="5IFTY FRIDAYS" width={1130} height={685} priority sizes="(min-width: 1024px) 720px, 92vw" className="h-auto w-full max-w-[720px]" /></h1>
        <p className="mt-8 max-w-xl font-body text-xl text-white">Every Friday at {FF.venue.name}, Houston.{night?.ladiesUntil && night.rsvp ? ` Ladies free until ${night.ladiesUntil} with RSVP.` : ''}</p>
        {night ? (
          <div className="mt-7 grid max-w-3xl gap-3 sm:grid-cols-3">
            {night.rsvp ? <a href="#rsvp" className={`${cta} bg-white text-black hover:bg-white/85`}>RSVP now</a> : null}
            <a href="#section" className={`${cta} border-2 border-white hover:bg-white hover:text-black`}>Reserve a section</a>
            {night.celebration.enabled ? <a href="#celebrate" className={`${cta} border-2 border-white hover:bg-white hover:text-black`}>Celebrate with us</a> : null}
          </div>
        ) : <p className="mt-6 max-w-xl font-body text-lg text-white/75">Bookings are not open yet. Follow <a className="underline" href={FF.instagram.href}>{FF.instagram.handle}</a> for the opening date.</p>}
      </header>

      {night ? <main className="mx-auto max-w-6xl px-5 pb-20"><BookingDesk key={night.date} fridays={fridays.map(({ date, short, label, title, open }) => ({ date, short, label, title, open }))} initial={night} publishableKey={process.env.NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY?.trim() ?? ''} /></main> : null}

      <section className="border-t border-white/20">
        <div className="mx-auto grid max-w-6xl gap-10 px-5 py-16 md:grid-cols-2 md:items-center">
          <PromoVideo />
          <div className="font-body text-base text-white/80">
            <h2><Image src="/images/brands/supreme-htx-logo.webp" alt="Supreme HTX" width={1381} height={490} sizes="(min-width: 768px) 448px, 92vw" className="h-auto w-full max-w-md" /></h2>
            <p className="mt-4"><a className="underline underline-offset-4" href={`https://maps.google.com/?q=${encodeURIComponent(`${FF.venue.name}, ${address}`)}`} target="_blank" rel="noopener noreferrer">{address}</a></p>
            <h3 className="mt-8 font-display text-2xl font-black uppercase text-white">Entry</h3>
            <ul className="mt-2 list-disc space-y-1 pl-5">
              <li>18+ to enter, 21+ to drink. Valid ID required.</li>
              <li>Every QR code works once.</li>
              <li>Entry is subject to capacity and venue policy.</li>
            </ul>
            <p className="mt-8"><a className="underline underline-offset-4" href={FF.instagram.href} target="_blank" rel="noopener noreferrer">{FF.instagram.handle}</a> and <a className="underline underline-offset-4" href={FF.venueInstagram.href} target="_blank" rel="noopener noreferrer">{FF.venueInstagram.handle}</a> on Instagram</p>
          </div>
        </div>
      </section>

      {faqs.length ? (
        <section className="border-t border-white/20">
          <div className="mx-auto max-w-3xl px-5 py-16">
            <h2 className="font-display text-5xl font-black uppercase leading-none">Questions</h2>
            <div className="mt-6 divide-y divide-white/20 border-y border-white/20">
              {faqs.map(([q, a]) => <details key={q} className="group py-4"><summary className="cursor-pointer font-body text-lg font-semibold">{q}</summary><p className="mt-2 font-body text-base text-white/80">{a}</p></details>)}
            </div>
          </div>
        </section>
      ) : null}

      <footer className="border-t border-white/20">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-6 px-5 py-10 font-body text-sm text-white/65">
          <a href={FHG_ORIGIN} aria-label="Fifty Hospitality Group home"><Image src={FF.parentLogo} alt="5IFTY Hospitality Group" width={900} height={495} className="h-14 w-auto" /></a>
          <p>Questions? <a className="underline" href={`mailto:${FF.supportEmail}`}>{FF.supportEmail}</a></p>
          <p>Tickets powered by LoveNRnB. <a className="underline" href={`${TICKETS}/privacy`}>Privacy</a></p>
        </div>
      </footer>
    </div>
  )
}
