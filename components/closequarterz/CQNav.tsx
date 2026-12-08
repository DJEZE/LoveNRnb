'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { useState } from 'react'

const LINKS = [
  { href: '/closequarterz/sessions', label: 'Live Sessions' },
  { href: '/closequarterz/dj-sets', label: 'DJ Sets' },
  { href: '/closequarterz/artists', label: 'Artists' },
  { href: '/closequarterz/discover', label: 'Discover' },
  { href: '/closequarterz/upcoming', label: 'Upcoming' },
  { href: '/closequarterz/submit', label: 'Submit' },
]

export function CQNav() {
  const pathname = usePathname()
  const [open, setOpen] = useState(false)

  return (
    <header className="fixed top-0 left-0 right-0 z-50 border-b border-white/[0.06] bg-[#070707]/90 backdrop-blur-md">
      <div className="max-w-7xl mx-auto px-4 h-16 flex items-center justify-between gap-8">

        {/* Wordmark */}
        <Link href="/closequarterz" className="flex-shrink-0">
          <span className="font-display text-sm font-black uppercase tracking-[0.3em] text-white">
            Close<span className="text-cq">Quarterz</span>
          </span>
        </Link>

        {/* Desktop nav */}
        <nav className="hidden md:flex items-center gap-6">
          {LINKS.map(({ href, label }) => {
            const active = pathname === href || pathname.startsWith(href + '/')
            return (
              <Link
                key={href}
                href={href}
                className={`font-body text-xs uppercase tracking-[0.15em] transition-colors ${
                  active ? 'text-cq' : 'text-white/50 hover:text-white'
                }`}
              >
                {label}
              </Link>
            )
          })}
        </nav>

        {/* Right side */}
        <div className="hidden md:flex items-center gap-4">
          <Link
            href="/"
            className="font-body text-2xs uppercase tracking-[0.15em] text-white/30 hover:text-white/60 transition-colors"
          >
            ← LoveNRnB
          </Link>
        </div>

        {/* Mobile hamburger */}
        <button
          className="md:hidden p-2 text-white/60"
          onClick={() => setOpen(!open)}
          aria-label="Toggle menu"
        >
          <span className="block w-5 h-px bg-current mb-1" />
          <span className="block w-5 h-px bg-current mb-1" />
          <span className="block w-3 h-px bg-current" />
        </button>
      </div>

      {/* Mobile drawer */}
      {open && (
        <div className="md:hidden border-t border-white/[0.06] bg-[#070707] px-4 pb-6 pt-4">
          {LINKS.map(({ href, label }) => (
            <Link
              key={href}
              href={href}
              onClick={() => setOpen(false)}
              className="block py-3 font-body text-sm uppercase tracking-[0.15em] text-white/60 hover:text-white border-b border-white/[0.04] transition-colors"
            >
              {label}
            </Link>
          ))}
          <Link
            href="/"
            onClick={() => setOpen(false)}
            className="block pt-4 font-body text-xs uppercase tracking-[0.15em] text-white/30"
          >
            ← LoveNRnB
          </Link>
        </div>
      )}
    </header>
  )
}
