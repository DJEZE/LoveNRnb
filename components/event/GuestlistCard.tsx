'use client'

import { useEffect, useRef, useState } from 'react'
import { User, X } from 'lucide-react'
import { GUESTLIST_PAGE, type GuestlistPerson } from '@/lib/tickets/guestlist-view'

export function GuestlistCard({
  slug,
  count,
  displayCount,
  people,
  more,
}: {
  slug: string
  count: number
  displayCount: string
  people: GuestlistPerson[]
  more: number
}) {
  const [open, setOpen] = useState(false)
  const [listed, setListed] = useState(people)
  const [left, setLeft] = useState(more)
  const [offset, setOffset] = useState(people.length)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const closeRef = useRef<HTMLButtonElement>(null)
  const avatarSlots = Math.min(3, Math.max(people.length, count >= 3 ? 3 : count))

  useEffect(() => {
    if (!open) return
    closeRef.current?.focus()
    function onKey(event: KeyboardEvent) {
      if (event.key === 'Escape') setOpen(false)
    }
    document.addEventListener('keydown', onKey)
    const previous = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      document.removeEventListener('keydown', onKey)
      document.body.style.overflow = previous
    }
  }, [open])

  async function showMore() {
    setLoading(true)
    setError(null)
    try {
      const res = await fetch(`/api/events/${encodeURIComponent(slug)}/guestlist?offset=${offset}`)
      if (!res.ok) {
        setError('Could not load more names.')
        return
      }
      const data = await res.json() as { people?: unknown }
      const next = Array.isArray(data.people) ? data.people.flatMap(readPerson) : []
      setListed((current) => [...current, ...next])
      setOffset((current) => current + next.length)
      setLeft((current) => (next.length < GUESTLIST_PAGE ? 0 : Math.max(0, current - next.length)))
    } catch {
      setError('Could not load more names.')
    } finally {
      setLoading(false)
    }
  }

  return (
    <section className="mt-4" aria-label="Guestlist" data-testid="guestlist-card">
      <div className="flex items-center justify-between gap-3 rounded-2xl bg-zinc-900 px-4 py-3.5">
        <div className="min-w-0">
          <p className="font-body text-base font-semibold text-white">Guestlist</p>
          <p className="mt-0.5 font-body text-sm text-zinc-500">{displayCount} going</p>
        </div>
        <div className="flex shrink-0 items-center gap-3">
          <div className="flex items-center" aria-hidden="true">
            {Array.from({ length: avatarSlots }, (_, index) => (
              <span key={index} className="-ml-2 first:ml-0">
                <GuestAvatar imageUrl={people[index]?.imageUrl ?? null} />
              </span>
            ))}
          </div>
          <button
            type="button"
            onClick={() => setOpen(true)}
            aria-haspopup="dialog"
            aria-label="View guestlist"
            data-testid="guestlist-view"
            className="h-8 rounded-full bg-white px-4 font-body text-sm font-semibold text-black"
          >
            View
          </button>
        </div>
      </div>
      {open ? (
        <div
          className="fixed inset-0 z-[100] flex items-end justify-center bg-black/70 sm:items-center"
          onClick={() => setOpen(false)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="guestlist-title"
            data-testid="guestlist-sheet"
            className="flex max-h-[85vh] w-full max-w-md flex-col overflow-hidden rounded-t-3xl bg-zinc-950 shadow-2xl sm:rounded-3xl"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3 border-b border-white/10 px-4 py-4">
              <div>
                <h2 id="guestlist-title" className="font-body text-lg font-semibold text-white">Guestlist</h2>
                <p className="mt-0.5 font-body text-sm text-zinc-500">{displayCount} going</p>
              </div>
              <button
                ref={closeRef}
                type="button"
                onClick={() => setOpen(false)}
                aria-label="Close guestlist"
                className="inline-flex h-9 w-9 items-center justify-center rounded-full bg-zinc-900 text-white"
              >
                <X size={18} aria-hidden />
              </button>
            </div>
            <ul className="min-h-0 flex-1 overflow-y-auto">
              {listed.length === 0 ? (
                <li className="px-4 py-8 font-body text-sm text-zinc-500">
                  Guests with accounts show up here.
                </li>
              ) : listed.map((person, index) => (
                <li key={`${person.name}-${index}`} className="flex items-center gap-3 border-b border-white/10 px-4 py-3" data-testid="guestlist-person">
                  <GuestAvatar imageUrl={person.imageUrl} size="md" />
                  <span className="font-body text-sm text-white">{person.name}</span>
                </li>
              ))}
            </ul>
            {left > 0 || error ? (
              <div className="border-t border-white/10 px-4 py-4">
                {left > 0 ? <p className="mb-3 font-body text-sm text-zinc-500">and {left} more</p> : null}
                {error ? <p className="mb-3 font-body text-sm text-[#CC0000]" role="alert">{error}</p> : null}
                {left > 0 ? (
                  <button
                    type="button"
                    onClick={showMore}
                    disabled={loading}
                    className="h-10 rounded-full border border-white/20 px-4 font-body text-sm font-semibold text-white disabled:opacity-50"
                  >
                    {loading ? 'Loading…' : 'Show more'}
                  </button>
                ) : null}
              </div>
            ) : null}
          </div>
        </div>
      ) : null}
    </section>
  )
}

function GuestAvatar({ imageUrl, size = 'sm' }: { imageUrl: string | null; size?: 'sm' | 'md' }) {
  const box = size === 'sm' ? 'h-8 w-8' : 'h-10 w-10'
  return (
    <span className={`inline-flex ${box} shrink-0 items-center justify-center overflow-hidden rounded-full border-2 border-zinc-900 bg-zinc-800 text-white/70`}>
      {imageUrl ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={imageUrl} alt="" className="h-full w-full object-cover" />
      ) : (
        <User size={size === 'sm' ? 16 : 18} strokeWidth={1.75} aria-hidden />
      )}
    </span>
  )
}

function readPerson(value: unknown): GuestlistPerson[] {
  if (!value || typeof value !== 'object') return []
  const person = value as { name?: unknown; imageUrl?: unknown }
  if (typeof person.name !== 'string') return []
  if (person.imageUrl !== null && typeof person.imageUrl !== 'string') return []
  return [{ name: person.name, imageUrl: person.imageUrl }]
}
