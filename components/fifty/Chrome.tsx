import Image from 'next/image'
import Link from 'next/link'
import { FIFTY } from '@/lib/brands/fifty'

const LINKS = [
  { href: '/fiftyhospitality/events', label: 'Events' },
  { href: '/fiftyhospitality/vip', label: 'VIP & Sections' },
  { href: '/fiftyhospitality/guestlist', label: 'Guestlist' },
  { href: '/fiftyhospitality/join', label: 'Join Our Team' },
  { href: '/fiftyhospitality/contact', label: 'Contact' },
]

export function FiftyNav() {
  return (
    <header className="sticky top-0 z-40 border-b border-[#F3062D]/20 bg-black/90 backdrop-blur">
      <div className="mx-auto flex max-w-6xl items-center justify-between gap-6 px-5 py-4">
        <Link href="/fiftyhospitality" aria-label="5IFTY Hospitality Group">
          <Image src="/images/brands/5ifty-logo.png" alt="5IFTY Hospitality Group" width={1400} height={770} priority className="h-9 w-auto" />
        </Link>
        <nav aria-label="Fifty Hospitality" className="flex gap-5 overflow-x-auto whitespace-nowrap font-body text-[11px] uppercase tracking-[0.2em] text-white/70">
          {LINKS.map((l) => <Link key={l.href} href={l.href} className="hover:text-[#F3062D]">{l.label}</Link>)}
        </nav>
      </div>
    </header>
  )
}

export function FiftyFooter() {
  return (
    <footer className="border-t border-[#F3062D]/20 px-5 py-10">
      <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 font-body text-xs text-white/50">
        <p>© {new Date().getFullYear()} {FIFTY.name} · 21+ events require valid ID</p>
        <div className="flex gap-5">
          {FIFTY.socials.map((s) => <a key={s.href} href={s.href} target="_blank" rel="noopener noreferrer" className="hover:text-white">{s.label}</a>)}
          <a href={`mailto:${FIFTY.contactEmail}`} className="hover:text-white">{FIFTY.contactEmail}</a>
        </div>
        <p>Tickets powered by LoveNRnB</p>
      </div>
    </footer>
  )
}

export function FiftyHeading({ kicker, title, children }: { kicker?: string; title: string; children?: React.ReactNode }) {
  return (
    <div className="mb-8">
      {kicker ? <p className="font-body text-[11px] uppercase tracking-[0.3em] text-[#F3062D]">{kicker}</p> : null}
      <h1 className="mt-2 font-display text-5xl font-black uppercase leading-[0.9] sm:text-7xl">{title}</h1>
      {children ? <div className="mt-4 max-w-2xl font-body text-sm text-white/65">{children}</div> : null}
    </div>
  )
}
