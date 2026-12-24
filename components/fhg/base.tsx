'use client'

import Link from 'next/link'
import { createContext, useContext, useEffect, useState, type ComponentProps, type ReactNode } from 'react'
import { fbq } from '@/lib/meta/pixel'

const PREFIX = '/fiftyhospitality'
const Base = createContext(PREFIX)

/** On fiftyhospitality.com pages live at /events; on lovenrnb.com and previews at /fiftyhospitality/events. */
export function FhgBase({ children }: { children: ReactNode }) {
  const [base, setBase] = useState(PREFIX)
  useEffect(() => { if (!window.location.pathname.startsWith(PREFIX)) setBase('') }, [])
  return <Base.Provider value={base}>{children}</Base.Provider>
}
export const useBase = () => useContext(Base)

/** Link to one of this site's own pages. Give the short path: "/events". */
export function FLink({ href, ...rest }: Omit<ComponentProps<typeof Link>, 'href'> & { href: string }) {
  const base = useBase()
  return <Link href={href === '/' ? base || '/' : `${base}${href}`} {...rest} />
}

type Metric = 'page_view' | 'brand_view' | 'event_view' | 'ticket_click' | 'gallery_view' | 'album_view' | 'video_play'
const PIXEL: Record<Metric, string | null> = {
  page_view: null, // the site-wide analytics already sends PageView
  brand_view: 'BrandView', event_view: 'EventListView', ticket_click: 'GetTicketsClick', gallery_view: 'GalleryView', album_view: 'AlbumView', video_play: 'VideoPlay',
}
/** Same Meta Pixel as every other site, told apart by brand and source domain. Purchases are only tracked at checkout. */
export function track(metric: Metric, key: string, extra: Record<string, unknown> = {}) {
  const name = PIXEL[metric]
  if (name) fbq('trackCustom', name, { source_domain: 'fiftyhospitality.com', content_name: key, ...extra })
  try {
    void fetch('/api/fhg/track', { method: 'POST', keepalive: true, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ metric, key }) }).catch(() => null)
  } catch { /* counting is never worth an error */ }
}

const seen = new Set<string>()
export function TrackView({ metric, id, brand }: { metric: Metric; id: string; brand?: string }) {
  useEffect(() => {
    const k = `${metric}:${id}`
    if (seen.has(k)) return
    seen.add(k)
    track(metric, id, brand ? { brand } : {})
  }, [metric, id, brand])
  return null
}

export function TicketLink({ href, slug, brand, className, external, children }: { href: string; slug: string; brand?: string; className?: string; external?: boolean; children: ReactNode }) {
  return <a href={href} className={className} {...(external ? { target: '_blank', rel: 'noopener noreferrer' } : {})} onClick={() => track('ticket_click', slug, { ...(brand ? { brand } : {}), event_slug: slug })}>{children}</a>
}

/** Keeps the page still and returns focus while a full screen layer is open. */
export function useLayer(open: boolean, close: () => void) {
  useEffect(() => {
    if (!open) return
    const before = document.activeElement as HTMLElement | null
    const overflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    const key = (e: KeyboardEvent) => {
      if (e.key === 'Escape') return close()
      if (e.key !== 'Tab') return
      const layer = document.querySelector<HTMLElement>('[data-fhg-layer]')
      const all = [...(layer?.querySelectorAll<HTMLElement>('a[href],button:not([disabled]),input,select,textarea,video,iframe') ?? [])].filter((x) => x.offsetParent !== null)
      if (all.length === 0) return
      const first = all[0], last = all[all.length - 1]
      if (!layer!.contains(document.activeElement)) { e.preventDefault(); first.focus() }
      else if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus() }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus() }
    }
    window.addEventListener('keydown', key)
    return () => { document.body.style.overflow = overflow; window.removeEventListener('keydown', key); before?.focus?.() }
  }, [open, close])
}
