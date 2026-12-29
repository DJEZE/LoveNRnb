'use client'

import { useEffect } from 'react'
import { utmFromSearch } from '@/lib/attribution/utm'

/** Invisible. Counts one visit to this event page, with the link name when the visitor came from a tagged link. */
export function EventViewPing({ slug }: { slug: string }) {
  useEffect(() => {
    const search = window.location.search
    const utm = utmFromSearch(search)
    const ref = new URLSearchParams(search).get('ref') || utm.utm_campaign || utm.utm_source || undefined
    fetch(`/api/events/${encodeURIComponent(slug)}/view`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ source: 'web', ref }),
      keepalive: true,
    }).catch(() => {})
  }, [slug])
  return null
}
