import Link from 'next/link'
import { DJEZE } from '@/lib/brands/djeze'

export function DjezeFooter() {
  return (
    <footer className="border-t border-white/10 px-5 py-10">
      <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 font-body text-xs text-white/50">
        <p>© {new Date().getFullYear()} DJEZE · {DJEZE.legalName}</p>
        <div className="flex gap-5">
          <a href={DJEZE.instagram} target="_blank" rel="noopener noreferrer" className="hover:text-white">Instagram</a>
          <a href={`mailto:${DJEZE.bookingEmail}`} className="hover:text-white">Booking</a>
          <Link href="/djeze/djeze-and-friends" className="hover:text-white">DJEZE &amp; Friends</Link>
        </div>
        <p>Tickets powered by LoveNRnB</p>
      </div>
    </footer>
  )
}
