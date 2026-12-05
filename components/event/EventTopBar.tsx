'use client'

import { useEffect, useState } from 'react'
import Image from 'next/image'
import Link from 'next/link'
import { Menu, X } from 'lucide-react'
import { NAV_LINKS } from '@/lib/data'
import type { NavLink } from '@/lib/types'

function MenuLink({ link, onNavigate }: { link: NavLink; onNavigate: () => void }) {
  const className = 'font-body text-xs font-medium uppercase tracking-[0.15em] text-white/60 hover:text-white'
  if (link.href.startsWith('/')) {
    return (
      <Link href={link.href} className={className} onClick={onNavigate}>
        {link.label}
      </Link>
    )
  }
  if (link.href.startsWith('mailto:') || link.href.startsWith('http')) {
    return (
      <a href={link.href} className={className} onClick={onNavigate}>
        {link.label}
      </a>
    )
  }
  return (
    <Link href="/" className={className} onClick={onNavigate}>
      {link.label}
    </Link>
  )
}

export function EventTopBar({ belowBanner = false }: { belowBanner?: boolean }) {
  const [open, setOpen] = useState(false)

  useEffect(() => {
    if (!open) return
    const previous = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      document.body.style.overflow = previous
    }
  }, [open])

  return (
    <header className={`sticky ${belowBanner ? 'top-9' : 'top-0'} z-50 border-b border-white/10 bg-black/95 backdrop-blur-md`}>
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-5 lg:px-8">
        <Link href="/" aria-label="LoveNRnB" className="shrink-0">
          <Image
            src="/images/lovenrnb-logo.png"
            alt="LoveNRnB"
            width={160}
            height={80}
            className="h-10 w-auto object-contain"
            priority
          />
        </Link>

        <nav className="hidden md:flex items-center gap-7" aria-label="Site">
          {NAV_LINKS.map((link) => (
            <MenuLink key={link.label} link={link} onNavigate={() => setOpen(false)} />
          ))}
        </nav>

        <button
          type="button"
          className="md:hidden text-white p-2"
          aria-label={open ? 'Close menu' : 'Open menu'}
          aria-expanded={open}
          onClick={() => setOpen((value) => !value)}
        >
          {open ? <X size={22} /> : <Menu size={22} />}
        </button>
      </div>

      {open ? (
        <nav className={`md:hidden fixed inset-x-0 ${belowBanner ? 'top-[6.25rem]' : 'top-16'} bottom-0 z-40 bg-black overflow-y-auto px-6 py-8`} aria-label="Site">
          <ul className="flex flex-col gap-6">
            {NAV_LINKS.map((link) => (
              <li key={link.label}>
                <Link
                  href={link.href.startsWith('/') ? link.href : '/'}
                  onClick={() => setOpen(false)}
                  className="font-display text-3xl uppercase text-white"
                >
                  {link.label}
                </Link>
                {link.children ? (
                  <ul className="mt-3 flex flex-col gap-2 pl-1">
                    {link.children.map((child) => (
                      <li key={child.label}>
                        <a
                          href={child.href}
                          onClick={() => setOpen(false)}
                          className="font-body text-sm uppercase tracking-[0.14em] text-white/50"
                        >
                          {child.label}
                        </a>
                      </li>
                    ))}
                  </ul>
                ) : null}
              </li>
            ))}
          </ul>
        </nav>
      ) : null}
    </header>
  )
}
