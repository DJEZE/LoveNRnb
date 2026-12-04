'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { ReactNode } from 'react'

const NAV: { href: string; label: string; exact?: boolean }[] = [
  { href: '/admin', label: 'Home', exact: true },
  { href: '/admin/events', label: 'Events' },
  { href: '/admin/analytics', label: 'Analytics' },
]

export default function AdminLayout({ children }: { children: ReactNode }) {
  const pathname = usePathname()
  const isLogin = pathname === '/admin/login'

  if (isLogin) return <>{children}</>

  return (
    <div className="min-h-screen bg-zinc-950 text-white flex">
      <aside className="w-56 bg-zinc-900 border-r border-zinc-800 flex flex-col shrink-0">
        <div className="px-5 py-5 border-b border-zinc-800">
          <span className="font-display font-black text-[#CC0000] uppercase text-sm tracking-widest">LoveNRnB</span>
          <p className="text-zinc-400 text-xs mt-0.5">Admin</p>
        </div>
        <nav className="flex-1 py-4">
          {NAV.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              className={`block px-5 py-3 text-sm transition-colors ${
                (item.exact ? pathname === item.href : pathname.startsWith(item.href))
                  ? 'bg-zinc-800 text-white'
                  : 'text-zinc-400 hover:text-white hover:bg-zinc-800/50'
              }`}
            >
              {item.label}
            </Link>
          ))}
        </nav>
        <div className="px-5 py-4 border-t border-zinc-800">
          <form action="/api/admin/auth" method="POST">
            <input type="hidden" name="action" value="logout" />
            <button type="submit" className="text-xs text-zinc-500 hover:text-white transition-colors">
              Sign out
            </button>
          </form>
        </div>
      </aside>
      <main className="flex-1 overflow-auto">{children}</main>
    </div>
  )
}
