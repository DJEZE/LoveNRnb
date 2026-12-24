'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { ReactNode, useEffect, useId, useState } from 'react'

type NavItem = {
  href: string
  label: string
  exact?: boolean
  icon: ReactNode
}

function icon(path: string) {
  return (
    <svg className="h-5 w-5" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.8} d={path} />
    </svg>
  )
}

const PRIMARY: NavItem[] = [
  {
    href: '/admin',
    label: 'Home',
    exact: true,
    icon: icon('M3 12l2-2m0 0l7-7 7 7M5 10v10a1 1 0 001 1h3m10-11l2 2m-2-2v10a1 1 0 01-1 1h-3m-6 0a1 1 0 001-1v-4a1 1 0 011-1h2a1 1 0 011 1v4a1 1 0 001 1m-6 0h6'),
  },
  {
    href: '/admin/events',
    label: 'Events',
    icon: icon('M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z'),
  },
  {
    href: '/admin/analytics',
    label: 'Sales',
    icon: icon('M12 8c-1.657 0-3 .895-3 2s1.343 2 3 2 3 .895 3 2-1.343 2-3 2m0-8c1.11 0 2.08.402 2.599 1M12 8V7m0 1v8m0 0v1m0-1c-1.11 0-2.08-.402-2.599-1M21 12a9 9 0 11-18 0 9 9 0 0118 0z'),
  },
  {
    href: '/admin/scan',
    label: 'Scan',
    exact: true,
    icon: icon('M4 8V6a2 2 0 012-2h2M16 4h2a2 2 0 012 2v2M20 16v2a2 2 0 01-2 2h-2M8 20H6a2 2 0 01-2-2v-2'),
  },
  {
    href: '/admin/customers',
    label: 'Customers',
    icon: icon('M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0z'),
  },
]

const MORE: NavItem[] = [
  {
    href: '/admin/fifty-hospitality',
    label: 'Fifty Hospitality',
    icon: icon('M3 21h18M5 21V5a2 2 0 012-2h10a2 2 0 012 2v16M9 7h1m4 0h1M9 11h1m4 0h1M9 15h1m4 0h1'),
  },
  {
    href: '/admin/brands',
    label: 'Brand pages',
    icon: icon('M4 6h16M4 12h16M4 18h10'),
  },
  {
    href: '/admin/door-staff',
    label: 'Door staff',
    icon: icon('M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0z'),
  },
  {
    href: '/admin/scanner',
    label: 'Scanners',
    icon: icon('M12 4v1m0 14v1M4 12h1m14 0h1M6.343 6.343l.707.707M16.95 16.95l.707.707M6.343 17.657l.707-.707M16.95 7.05l.707-.707M12 8a4 4 0 100 8 4 4 0 000-8z'),
  },
  {
    href: '/admin/fiftyfridays',
    label: 'FIFTY FRIDAYS',
    icon: icon('M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z'),
  },
  {
    href: '/admin/nightlife',
    label: 'Nightlife',
    icon: icon('M20.354 15.354A9 9 0 018.646 3.646 9.003 9.003 0 0012 21a9.003 9.003 0 008.354-5.646z'),
  },
  {
    href: '/admin/content',
    label: 'Website content',
    icon: icon('M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z'),
  },
  {
    href: '/admin/hosts',
    label: 'Event hosts',
    icon: icon('M5.121 17.804A9 9 0 1118.88 6.196M15 11a3 3 0 11-6 0 3 3 0 016 0z'),
  },
  {
    href: '/admin/venue-partners',
    label: 'Venue partners',
    icon: icon('M3 21h18M5 21V7l7-4 7 4v14M9 21v-6h6v6'),
  },
  {
    href: '/admin/disputes',
    label: 'Disputes',
    icon: icon('M12 9v2m0 4h.01M10.29 3.86L1.82 18a2 2 0 001.71 3h16.94a2 2 0 001.71-3L13.71 3.86a2 2 0 00-3.42 0z'),
  },
]

const SIGNOUT_ICON = icon('M17 16l4-4m0 0l-4-4m4 4H7m6 4v1a3 3 0 01-3 3H6a3 3 0 01-3-3V7a3 3 0 013-3h4a3 3 0 013 3v1')

const MORE_ICON = (
  <svg className="h-5 w-5" fill="currentColor" viewBox="0 0 24 24" aria-hidden="true">
    <circle cx="6" cy="12" r="1.4" />
    <circle cx="12" cy="12" r="1.4" />
    <circle cx="18" cy="12" r="1.4" />
  </svg>
)

function isActive(pathname: string, item: NavItem) {
  if (item.exact) return pathname === item.href
  return pathname === item.href || pathname.startsWith(`${item.href}/`)
}

function itemClass(active: boolean, layout: 'row' | 'sheet') {
  const shape = layout === 'row' ? 'rounded-lg' : 'rounded-xl'
  const tone = active ? 'bg-zinc-800 text-white' : 'text-zinc-300 hover:bg-zinc-800/70 hover:text-white'
  return `flex min-h-11 w-full items-center gap-3 ${shape} px-3 text-left text-sm ${tone}`
}

function SignOut({ layout }: { layout: 'row' | 'sheet' }) {
  return (
    <form action="/api/admin/auth" method="POST">
      <input type="hidden" name="action" value="logout" />
      <button type="submit" className={`${itemClass(false, layout)} text-left`}>
        {SIGNOUT_ICON}
        <span>Sign out</span>
      </button>
    </form>
  )
}

export default function AdminLayout({ children }: { children: ReactNode }) {
  const pathname = usePathname()
  const sheetId = useId()
  const [sheetOpen, setSheetOpen] = useState(false)
  // null follows the active route: open on a More page, closed otherwise.
  const [desktopMorePref, setDesktopMorePref] = useState<boolean | null>(null)

  const moreHasActive = MORE.some((item) => isActive(pathname, item))
  const desktopExpanded = desktopMorePref ?? moreHasActive

  useEffect(() => {
    setSheetOpen(false)
    setDesktopMorePref(null)
  }, [pathname])

  useEffect(() => {
    if (!sheetOpen) return
    const previous = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    function onKey(event: KeyboardEvent) {
      if (event.key === 'Escape') setSheetOpen(false)
    }
    window.addEventListener('keydown', onKey)
    return () => {
      document.body.style.overflow = previous
      window.removeEventListener('keydown', onKey)
    }
  }, [sheetOpen])

  if (pathname === '/admin/login') return <>{children}</>

  return (
    <div className="flex min-h-screen bg-zinc-950 text-white">
      <aside className="hidden w-56 shrink-0 flex-col border-r border-zinc-800 bg-zinc-900 lg:flex">
        <div className="border-b border-zinc-800 px-5 py-5">
          <span className="font-display text-sm font-black uppercase tracking-widest text-[#CC0000]">LoveNRnB</span>
          <p className="mt-0.5 text-xs text-zinc-400">Admin</p>
        </div>
        <nav aria-label="Admin" className="flex flex-1 flex-col gap-1 px-2 py-3">
          {PRIMARY.map((item) => {
            const active = isActive(pathname, item)
            return (
              <Link
                key={item.href}
                href={item.href}
                aria-current={active ? 'page' : undefined}
                className={itemClass(active, 'row')}
              >
                {item.icon}
                <span>{item.label}</span>
              </Link>
            )
          })}

          <button
            type="button"
            aria-expanded={desktopExpanded}
            aria-controls="admin-more-desktop"
            onClick={() => setDesktopMorePref(!desktopExpanded)}
            className={itemClass(moreHasActive && !desktopExpanded, 'row')}
          >
            {MORE_ICON}
            <span className="flex-1 text-left">More</span>
            <svg className={`h-4 w-4 text-zinc-500 transition-transform ${desktopExpanded ? 'rotate-180' : ''}`} fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.8} d="M19 9l-7 7-7-7" />
            </svg>
          </button>

          {desktopExpanded && (
            <div id="admin-more-desktop" className="mt-1 flex flex-col gap-1 border-t border-zinc-800 pt-2">
              {MORE.map((item) => {
                const active = isActive(pathname, item)
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    aria-current={active ? 'page' : undefined}
                    className={itemClass(active, 'row')}
                  >
                    {item.icon}
                    <span>{item.label}</span>
                  </Link>
                )
              })}
              <SignOut layout="row" />
            </div>
          )}
        </nav>
      </aside>

      <main className="min-w-0 flex-1 overflow-auto pb-[calc(3.5rem+env(safe-area-inset-bottom))] lg:pb-0">
        {children}
      </main>

      {sheetOpen && (
        <div className="lg:hidden">
          <button
            type="button"
            aria-label="Close menu"
            className="fixed inset-0 z-40 bg-black/60"
            onClick={() => setSheetOpen(false)}
          />
          <div
            id={sheetId}
            role="dialog"
            aria-modal="true"
            aria-label="More"
            className="fixed inset-x-0 z-50 rounded-t-2xl border border-zinc-800 bg-zinc-900 px-3 pb-3 pt-2 shadow-2xl"
            style={{ bottom: 'calc(3.5rem + env(safe-area-inset-bottom))' }}
          >
            <div className="mx-auto mb-2 h-1 w-10 rounded-full bg-zinc-700" />
            <p className="px-3 pb-1 text-[11px] font-medium uppercase tracking-widest text-zinc-500">More</p>
            <div className="flex flex-col">
              {MORE.map((item) => {
                const active = isActive(pathname, item)
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    aria-current={active ? 'page' : undefined}
                    className={itemClass(active, 'sheet')}
                    onClick={() => setSheetOpen(false)}
                  >
                    {item.icon}
                    <span>{item.label}</span>
                  </Link>
                )
              })}
              <SignOut layout="sheet" />
            </div>
          </div>
        </div>
      )}

      <nav
        aria-label="Admin"
        className="fixed inset-x-0 bottom-0 z-50 border-t border-zinc-800 bg-zinc-950 pl-[env(safe-area-inset-left)] pr-[env(safe-area-inset-right)] pb-[env(safe-area-inset-bottom)] lg:hidden"
      >
        <div className="grid h-14 grid-cols-6">
          {PRIMARY.map((item) => {
            const active = isActive(pathname, item)
            return (
              <Link
                key={item.href}
                href={item.href}
                aria-current={active ? 'page' : undefined}
                className={`relative flex min-h-11 min-w-11 flex-col items-center justify-center gap-0.5 px-1 ${active ? 'text-white' : 'text-zinc-500'}`}
              >
                <span className={`absolute inset-x-3 top-0 h-0.5 rounded-full ${active ? 'bg-[#CC0000]' : 'bg-transparent'}`} />
                {item.icon}
                <span className="text-[11px] font-medium leading-none">{item.label}</span>
              </Link>
            )
          })}
          <button
            type="button"
            aria-expanded={sheetOpen}
            aria-controls={sheetId}
            onClick={() => setSheetOpen((open) => !open)}
            className={`relative flex min-h-11 min-w-11 flex-col items-center justify-center gap-0.5 px-1 ${sheetOpen || moreHasActive ? 'text-white' : 'text-zinc-500'}`}
          >
            <span className={`absolute inset-x-3 top-0 h-0.5 rounded-full ${moreHasActive ? 'bg-[#CC0000]' : 'bg-transparent'}`} />
            {MORE_ICON}
            <span className="text-[11px] font-medium leading-none">More</span>
          </button>
        </div>
      </nav>
    </div>
  )
}
