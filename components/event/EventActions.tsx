'use client'

import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { ArrowLeft, Bookmark, Share2 } from 'lucide-react'

const STORAGE_KEY = 'lovenrnb.savedEvents'

type SavedEvents = { v: 1; slugs: string[] }

function readSaved(): string[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (!raw) return []
    const parsed = JSON.parse(raw) as SavedEvents
    if (!parsed || parsed.v !== 1 || !Array.isArray(parsed.slugs)) return []
    return parsed.slugs.filter((slug) => typeof slug === 'string')
  } catch {
    return []
  }
}

function writeSaved(slugs: string[]) {
  const payload: SavedEvents = { v: 1, slugs }
  localStorage.setItem(STORAGE_KEY, JSON.stringify(payload))
}

export function EventActions({
  slug,
  eventName,
  tagline,
  overlay = false,
}: {
  slug: string
  eventName: string
  tagline: string
  overlay?: boolean
}) {
  const router = useRouter()
  const [saved, setSaved] = useState(false)
  const [toast, setToast] = useState<string | null>(null)
  const iconButton = overlay
    ? 'flex h-10 w-10 items-center justify-center border border-white/15 bg-black/60 text-white hover:border-white/40'
    : 'flex h-10 w-10 items-center justify-center border border-white/15 text-white hover:border-white/40'

  useEffect(() => {
    let cancel = false
    fetch('/api/customer/saved-events', { credentials: 'include' })
      .then(async (response) => {
        if (!response.ok) {
          if (!cancel) setSaved(readSaved().includes(slug))
          return
        }
        const data = await response.json() as { events?: { slug: string }[] }
        if (cancel) return
        setSaved((data.events ?? []).some((event) => event.slug === slug))
      })
      .catch(() => {
        if (!cancel) setSaved(readSaved().includes(slug))
      })
    return () => { cancel = true }
  }, [slug])

  useEffect(() => {
    if (!toast) return
    const id = window.setTimeout(() => setToast(null), 2400)
    return () => window.clearTimeout(id)
  }, [toast])

  function onSave() {
    const next = !readSaved().includes(slug)
    const slugs = readSaved().filter((item) => item !== slug)
    if (next) slugs.push(slug)
    writeSaved(slugs)
    setSaved(next)
    void fetch('/api/customer/saved-events', {
      method: next ? 'POST' : 'DELETE',
      credentials: 'include',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ slug }),
    }).catch(() => undefined)
    setToast(next ? 'Saved' : 'Removed')
  }

  async function onShare() {
    const url = new URL(`/e/${slug}`, window.location.origin).href
    const payload = { title: eventName, text: tagline || eventName, url }
    if (typeof navigator.share === 'function') {
      try {
        await navigator.share(payload)
        return
      } catch (error) {
        if (error instanceof DOMException && error.name === 'AbortError') return
      }
    }
    try {
      await navigator.clipboard.writeText(url)
      setToast('Link copied')
    } catch {
      setToast('Could not copy the link')
    }
  }

  function onBack() {
    if (window.history.length > 1) router.back()
    else router.push('/')
  }

  const buttons = (
    <div className="flex items-center gap-2">
      <button
        type="button"
        onClick={onSave}
        aria-pressed={saved}
        aria-label={saved ? 'Saved' : 'Save'}
        className={iconButton}
      >
        <Bookmark size={16} fill={saved ? 'currentColor' : 'none'} />
      </button>
      <button
        type="button"
        onClick={onShare}
        aria-label="Share"
        className={iconButton}
      >
        <Share2 size={16} />
      </button>
    </div>
  )

  return (
    <>
      {overlay ? (
        <div className="absolute inset-x-0 top-0 z-10 flex items-center justify-between p-3">
          <button type="button" onClick={onBack} aria-label="Back" className={iconButton}>
            <ArrowLeft size={16} />
          </button>
          {buttons}
        </div>
      ) : buttons}
      {toast ? (
        <p
          role="status"
          className="fixed bottom-24 left-1/2 z-40 -translate-x-1/2 bg-white px-4 py-2 font-body text-sm text-black"
        >
          {toast}
        </p>
      ) : null}
    </>
  )
}
