'use client'

import { useEffect } from 'react'
import { isLayloUrl, leadForPath } from '@/lib/meta/events'
import { currentExternalId, trackLead } from '@/lib/meta/pixel'

/**
 * Laylo sign-ups happen on laylo.com, where our pixel cannot see them. So every click on a Laylo link
 * (nav, calendar, event and Live pages) sends a Lead: the browser pixel plus the Conversions API copy,
 * both with the same event id so Meta counts it once. Sends only the form name, the page path and the pixel's hashed visitor ID.
 * Renders nothing and never blocks the click.
 */
export function MetaLayloClicks() {
  useEffect(() => {
    function onClick(event: MouseEvent) {
      try {
        const link = (event.target as Element | null)?.closest?.('a')
        const href = link?.getAttribute('href')
        if (!href || !isLayloUrl(href)) return
        if (typeof crypto === 'undefined' || typeof crypto.randomUUID !== 'function') return
        const lead = leadForPath({ contentName: 'laylo', pathname: window.location.pathname, uuid: crypto.randomUUID() })
        if (!lead) return
        trackLead(lead.params, lead.eventId)
        void fetch('/api/meta/lead', {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ eventId: lead.eventId, contentName: 'laylo', path: window.location.pathname, externalId: currentExternalId() }),
          keepalive: true,
        }).catch(() => {})
      } catch {
        // Tracking must never get in the way of the link.
      }
    }
    document.addEventListener('click', onClick, true)
    return () => document.removeEventListener('click', onClick, true)
  }, [])
  return null
}
