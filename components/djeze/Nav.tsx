import Link from 'next/link'

const LINKS = [
  { href: '/djeze/about', label: 'About' },
  { href: '/djeze/events', label: 'Events' },
  { href: '/djeze/music', label: 'Music & Mixes' },
  { href: '/djeze/portfolio', label: 'Portfolio' },
  { href: '/djeze/journal', label: 'Journal' },
  { href: '/djeze/press', label: 'Press' },
  { href: '/djeze/contact', label: 'Contact' },
]

export function DjezeNav() {
  return (
    <header className="sticky top-0 z-40 border-b border-white/10 bg-black/85 backdrop-blur">
      <div className="mx-auto flex max-w-6xl items-center justify-between gap-6 px-5 py-4">
        <Link href="/djeze" className="font-display text-2xl font-black tracking-tight">DJEZE</Link>
        <nav aria-label="DJEZE" className="flex gap-5 overflow-x-auto whitespace-nowrap font-body text-[11px] uppercase tracking-[0.2em] text-white/70">
          <Link href="/djeze" className="hover:text-white">Home</Link>
          {LINKS.map((l) => (
            <Link key={l.href} href={l.href} className="hover:text-white">{l.label}</Link>
          ))}
        </nav>
      </div>
    </header>
  )
}
