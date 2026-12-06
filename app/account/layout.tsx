'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { useClerk, useUser } from '@clerk/nextjs'
import { useEffect, type ReactNode } from 'react'

type NavItem = { href: string; label: string; exact?: boolean; icon: ReactNode }

function icon(path: string) {
  return (
    <svg className="h-5 w-5" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.8} d={path} />
    </svg>
  )
}

const SIGNOUT_ICON = icon('M17 16l4-4m0 0l-4-4m4 4H7m6 4v1a3 3 0 01-3 3H6a3 3 0 01-3-3V7a3 3 0 013-3h4a3 3 0 013 3v1')

const NAV: NavItem[] = [
  {
    href: '/account',
    label: 'Home',
    exact: true,
    icon: icon('M3 12l2-2m0 0l7-7 7 7M5 10v10a1 1 0 001 1h3m10-11l2 2m-2-2v10a1 1 0 01-1 1h-3m-6 0a1 1 0 001-1v-4a1 1 0 011-1h2a1 1 0 011 1v4a1 1 0 001 1m-6 0h6'),
  },
  {
    href: '/account/tickets',
    label: 'Tickets',
    icon: icon('M15 5v2m0 4v2m0 4v2M5 5a2 2 0 00-2 2v3a2 2 0 110 4v3a2 2 0 002 2h14a2 2 0 002-2v-3a2 2 0 110-4V7a2 2 0 00-2-2H5z'),
  },
]

function isActive(pathname: string, item: NavItem) {
  if (item.exact) return pathname === item.href
  return pathname === item.href || pathname.startsWith(`${item.href}/`)
}

function itemClass(active: boolean) {
  const tone = active ? 'bg-zinc-800 text-white' : 'text-zinc-300 hover:bg-zinc-800/70 hover:text-white'
  return `flex min-h-11 w-full items-center gap-3 rounded-lg px-3 text-left text-sm transition-colors ${tone}`
}

export default function AccountLayout({ children }: { children: ReactNode }) {
  const pathname = usePathname()
  const { user, isLoaded, isSignedIn } = useUser()
  const { signOut } = useClerk()

  useEffect(() => {
    if (!isLoaded) return
    if (!isSignedIn) {
      window.location.href = `https://accounts.lovenrnb.com/sign-in?redirect_url=${encodeURIComponent(window.location.href)}`
    }
  }, [isLoaded, isSignedIn])

  if (!isLoaded || !isSignedIn) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-zinc-950">
        <div className="h-6 w-6 animate-spin rounded-full border-2 border-zinc-700 border-t-[#CC0000]" />
      </div>
    )
  }

  const handleSignOut = () => signOut({ redirectUrl: '/' })

  const initial = (user?.firstName?.[0] ?? user?.emailAddresses[0]?.emailAddress?.[0] ?? '?').toUpperCase()
  const displayName = user?.firstName ?? 'Account'
  const email = user?.emailAddresses[0]?.emailAddress ?? ''

  return (
    <div className="flex min-h-screen bg-zinc-950 text-white">

      {/* Desktop sidebar */}
      <aside className="hidden w-56 shrink-0 flex-col border-r border-zinc-800 bg-zinc-900 lg:flex">
        <div className="border-b border-zinc-800 px-5 py-5">
          <span className="font-display text-sm font-black uppercase tracking-widest text-[#CC0000]">LoveNRnB</span>
          <p className="mt-0.5 text-xs text-zinc-400">My Account</p>
        </div>

        <nav aria-label="Account" className="flex flex-1 flex-col gap-1 px-2 py-3">
          {NAV.map((item) => {
            const active = isActive(pathname, item)
            return (
              <Link key={item.href} href={item.href} aria-current={active ? 'page' : undefined} className={itemClass(active)}>
                {item.icon}
                <span>{item.label}</span>
              </Link>
            )
          })}
        </nav>

        <div className="border-t border-zinc-800 px-2 py-3 space-y-1">
          {user && (
            <div className="flex items-center gap-3 px-3 py-2">
              <div className="h-7 w-7 rounded-full bg-[#CC0000] flex items-center justify-center text-xs font-black text-white shrink-0">
                {initial}
              </div>
              <div className="min-w-0">
                <p className="text-xs font-medium text-white truncate">{displayName}</p>
                <p className="text-[10px] text-zinc-500 truncate">{email}</p>
              </div>
            </div>
          )}
          <button type="button" onClick={handleSignOut} className={itemClass(false)}>
            {SIGNOUT_ICON}
            <span>Sign out</span>
          </button>
        </div>
      </aside>

      {/* Main content */}
      <main className="min-w-0 flex-1 overflow-auto pb-[calc(3.5rem+env(safe-area-inset-bottom))] lg:pb-0">
        {children}
      </main>

      {/* Mobile bottom nav */}
      <nav
        aria-label="Account"
        className="fixed inset-x-0 bottom-0 z-50 border-t border-zinc-800 bg-zinc-950 pl-[env(safe-area-inset-left)] pr-[env(safe-area-inset-right)] pb-[env(safe-area-inset-bottom)] lg:hidden"
      >
        <div className="grid h-14 grid-cols-3">
          {NAV.map((item) => {
            const active = isActive(pathname, item)
            return (
              <Link
                key={item.href}
                href={item.href}
                aria-current={active ? 'page' : undefined}
                className={`relative flex flex-col items-center justify-center gap-0.5 px-1 ${active ? 'text-white' : 'text-zinc-500'}`}
              >
                <span className={`absolute inset-x-3 top-0 h-0.5 rounded-full ${active ? 'bg-[#CC0000]' : 'bg-transparent'}`} />
                {item.icon}
                <span className="text-[11px] font-medium leading-none">{item.label}</span>
              </Link>
            )
          })}
          <button
            type="button"
            onClick={handleSignOut}
            className="relative flex flex-col items-center justify-center gap-0.5 px-1 text-zinc-500 hover:text-white transition-colors"
          >
            {SIGNOUT_ICON}
            <span className="text-[11px] font-medium leading-none">Sign out</span>
          </button>
        </div>
      </nav>
    </div>
  )
}
