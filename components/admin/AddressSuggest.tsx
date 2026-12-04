'use client'

import { useEffect, useRef, useState } from 'react'
import type { PlaceAddress, PlaceSuggestion } from '@/lib/places'

export function AddressSuggest({
  value,
  onChange,
  onPick,
}: {
  value: string
  onChange: (value: string) => void
  onPick: (place: PlaceAddress) => void
}) {
  const [suggestions, setSuggestions] = useState<PlaceSuggestion[]>([])
  const sessionToken = useRef(typeof crypto !== 'undefined' ? crypto.randomUUID() : 'session')
  const disabled = useRef(false)

  useEffect(() => {
    const query = value.trim()
    if (disabled.current || query.length < 3) {
      setSuggestions([])
      return
    }
    const handle = window.setTimeout(() => {
      void fetch('/api/admin/places/autocomplete', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ query, sessionToken: sessionToken.current }),
      })
        .then(async (res) => {
          if (!res.ok) return { enabled: false, suggestions: [] as PlaceSuggestion[] }
          return res.json() as Promise<{ enabled?: boolean; suggestions?: PlaceSuggestion[] }>
        })
        .then((body) => {
          if (!body.enabled) {
            disabled.current = true
            setSuggestions([])
            return
          }
          setSuggestions(body.suggestions ?? [])
        })
        .catch(() => setSuggestions([]))
    }, 200)
    return () => window.clearTimeout(handle)
  }, [value])

  async function choose(suggestion: PlaceSuggestion) {
    setSuggestions([])
    const res = await fetch('/api/admin/places/details', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ placeId: suggestion.placeId, sessionToken: sessionToken.current }),
    }).catch(() => null)
    sessionToken.current = crypto.randomUUID()
    if (!res?.ok) return
    const body = await res.json().catch(() => null) as { enabled?: boolean; place?: PlaceAddress | null } | null
    if (!body?.enabled || !body.place) return
    onPick(body.place)
  }

  return (
    <div className="relative">
      <input
        id="venue-address"
        type="text"
        required
        value={value}
        onChange={(event) => onChange(event.target.value)}
        placeholder="100 Sample Street"
        autoComplete="off"
        className="w-full bg-transparent text-sm text-white placeholder-zinc-600 focus:outline-none"
      />
      {suggestions.length > 0 ? (
        <ul className="absolute left-0 right-0 top-full z-20 mt-2 border border-zinc-700 bg-zinc-950">
          {suggestions.map((suggestion) => (
            <li key={suggestion.placeId}>
              <button
                type="button"
                onClick={() => void choose(suggestion)}
                className="block w-full px-3 py-2 text-left text-sm text-white hover:bg-zinc-800"
              >
                {suggestion.label}
              </button>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  )
}
