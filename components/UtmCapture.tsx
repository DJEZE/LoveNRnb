'use client'

import { usePathname } from 'next/navigation'
import { useEffect } from 'react'
import { isMetaExcludedPath } from '@/lib/meta/events'
import { UTM_COOKIE, UTM_COOKIE_DAYS, nextUtmCookie } from '@/lib/attribution/utm'

/** Invisible. Saves UTM values from the landing URL to a first-party cookie. Skips admin, scan, pass and buy pages. */
export function UtmCapture() {
  const pathname = usePathname()
  useEffect(() => {
    if (isMetaExcludedPath(pathname)) return
    try {
      const value = nextUtmCookie(window.location.search)
      if (!value) return
      const secure = window.location.protocol === 'https:' ? '; Secure' : ''
      document.cookie = `${UTM_COOKIE}=${value}; Max-Age=${UTM_COOKIE_DAYS * 24 * 60 * 60}; Path=/; SameSite=Lax${secure}`
    } catch {
      // Cookies blocked. Checkout still works, it just has no UTM.
    }
  }, [pathname])
  return null
}
