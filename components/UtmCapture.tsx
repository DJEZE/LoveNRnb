'use client'

import { usePathname } from 'next/navigation'
import { useEffect } from 'react'
import { cookieValue, isMetaExcludedPath, readBrowserMetaCookies } from '@/lib/meta/events'
import { setExternalId } from '@/lib/meta/pixel'
import { CLICK_COOKIE, CLICK_COOKIE_DAYS, VISITOR_COOKIE, VISITOR_COOKIE_DAYS, browserSha256, isVisitorId, nextClickCookie } from '@/lib/meta/visitor'
import { UTM_COOKIE, UTM_COOKIE_DAYS, nextUtmCookie } from '@/lib/attribution/utm'

function saveCookie(name: string, value: string, days: number) {
  const secure = window.location.protocol === 'https:' ? '; Secure' : ''
  document.cookie = `${name}=${value}; Max-Age=${days * 24 * 60 * 60}; Path=/; SameSite=Lax${secure}`
}

/** Invisible. Saves UTM values and the Facebook ad click from the landing URL to first-party cookies, and gives this browser a random ID. Skips admin, scan, pass and buy pages. */
export function UtmCapture() {
  const pathname = usePathname()
  useEffect(() => {
    if (isMetaExcludedPath(pathname)) return
    try {
      const utm = nextUtmCookie(window.location.search)
      if (utm) saveCookie(UTM_COOKIE, utm, UTM_COOKIE_DAYS)
      const click = nextClickCookie(window.location.search, cookieValue(CLICK_COOKIE), Date.now())
      if (click) saveCookie(CLICK_COOKIE, click, CLICK_COOKIE_DAYS)
      if (!isVisitorId(cookieValue(VISITOR_COOKIE))) saveCookie(VISITOR_COOKIE, crypto.randomUUID(), VISITOR_COOKIE_DAYS)
      // Read back: with cookies blocked the server can't see the ID either, so the pixel must not send one.
      const visitor = cookieValue(VISITOR_COOKIE)
      const id = isVisitorId(visitor) ? visitor : readBrowserMetaCookies().fbp
      if (id) void browserSha256(id).then((hashed) => setExternalId(hashed, 'guest'))
    } catch {
      // Cookies blocked. Checkout still works, it just has no UTM or ad click.
    }
  }, [pathname])
  return null
}
