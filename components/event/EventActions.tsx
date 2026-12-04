'use client'

import { useEffect, useState } from 'react'
import { Bookmark, Share2 } from 'lucide-react'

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
}: {
  slug: string
  eventName: string
  tagline: string
}) {
  const [saved, setSaved] = useState(false)
  const [toast, setToast] = useState<string | null>(null)

  useEffect(() => {
    setSaved(readSaved().includes(slug))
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

  return (
    <>
      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={onSave}
          aria-pressed={saved}
          aria-label={saved ? 'Saved' : 'Save'}
          className="flex h-10 w-10 items-center justify-center border border-white/15 text-white hover:border-white/40"
        >
          <Bookmark size={16} fill={saved ? 'currentColor' : 'none'} />
        </button>
        <button
          type="button"
          onClick={onShare}
          aria-label="Share"
          className="flex h-10 w-10 items-center justify-center border border-white/15 text-white hover:border-white/40"
        >
          <Share2 size={16} />
        </button>
      </div>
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
