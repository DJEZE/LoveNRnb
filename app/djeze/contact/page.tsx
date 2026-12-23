import type { Metadata } from 'next'
import { DJEZE } from '@/lib/brands/djeze'

export const metadata: Metadata = { title: 'Contact' }

export default function DjezeContact() {
  return (
    <section className="px-5 py-16">
      <div className="mx-auto max-w-3xl">
        <h1 className="font-display text-6xl font-black uppercase">Contact</h1>
        <p className="mt-4 font-body text-base text-white/70">Bookings, partnerships and collaborations.</p>
        <div className="mt-8 space-y-3 font-body text-sm">
          <p><span className="text-white/50">Email · </span><a href={`mailto:${DJEZE.bookingEmail}?subject=Booking%20inquiry`} className="underline underline-offset-4">{DJEZE.bookingEmail}</a></p>
          <p><span className="text-white/50">Instagram · </span><a href={DJEZE.instagram} target="_blank" rel="noopener noreferrer" className="underline underline-offset-4">@djeze__</a></p>
          <p><span className="text-white/50">Ticket help · </span><a href="mailto:tickets@lovenrnb.com" className="underline underline-offset-4">tickets@lovenrnb.com</a></p>
        </div>
      </div>
    </section>
  )
}
