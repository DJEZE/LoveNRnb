'use client'

import { useEffect, useState } from 'react'
import { parseSpotifyTrackUrl } from '@/lib/spotify'

type Preview = { title: string; artist: string | null; artUrl: string | null }

export function SpotifyTrackField({
  value,
  onChange,
  error,
  variant,
}: {
  value: string
  onChange: (value: string) => void
  error?: string | null
  variant: 'create' | 'edit'
}) {
  const [touched, setTouched] = useState(false)
  const [preview, setPreview] = useState<Preview | null>(null)
  const parsed = parseSpotifyTrackUrl(value)
  const canonical = parsed.ok ? parsed.url : null
  const inlineError = error ?? (!parsed.ok && touched ? parsed.error : null)

  useEffect(() => {
    if (!canonical) {
      setPreview(null)
      return
    }
    let cancelled = false
    const controller = new AbortController()
    const timer = window.setTimeout(() => {
      const url = canonical
      fetch(`/api/admin/spotify-preview?url=${encodeURIComponent(url)}`, { signal: controller.signal })
        .then(async (res) => (res.ok ? await res.json() as Preview : null))
        .then((body) => {
          if (cancelled) return
          if (!body || typeof body.title !== 'string' || !body.title.trim()) {
            setPreview(null)
            return
          }
          setPreview({
            title: body.title,
            artist: typeof body.artist === 'string' && body.artist.trim() ? body.artist : null,
            artUrl: typeof body.artUrl === 'string' && body.artUrl.startsWith('https://') ? body.artUrl : null,
          })
        })
        .catch(() => {})
    }, 300)
    return () => {
      cancelled = true
      controller.abort()
      window.clearTimeout(timer)
    }
  }, [canonical])

  const inputClass = variant === 'create'
    ? 'mt-2 w-full bg-zinc-900 border border-zinc-800 text-white px-4 py-3 text-sm rounded-xl focus:outline-none focus:border-zinc-600 placeholder-zinc-600'
    : 'mt-1 w-full bg-zinc-900 border border-zinc-700 text-white px-3 py-2.5 text-sm focus:outline-none focus:border-[#CC0000] placeholder-zinc-600'

  return (
    <div className={variant === 'create' ? 'mb-6' : undefined}>
      <label className="block" htmlFor="spotify-track-url">
        <span className={variant === 'create'
          ? 'text-white font-semibold text-base'
          : 'block text-xs text-zinc-400 mb-1 uppercase tracking-wider'}
        >
          Spotify song link
        </span>
        <input
          id="spotify-track-url"
          type="text"
          inputMode="url"
          spellCheck={false}
          autoCapitalize="off"
          autoCorrect="off"
          autoComplete="off"
          value={value}
          placeholder="https://open.spotify.com/track/…"
          onChange={(event) => onChange(event.target.value)}
          onBlur={() => {
            setTouched(true)
            const trimmed = value.trim()
            if (trimmed !== value) onChange(trimmed)
          }}
          className={inputClass}
        />
      </label>
      <p className="mt-1 text-xs text-zinc-500">Optional. open.spotify.com/track/… or spotify:track:…</p>
      {inlineError ? <p className="mt-1 text-xs text-red-400" role="alert">{inlineError}</p> : null}
      {preview ? (
        <p className="mt-2 flex items-center gap-2 text-xs">
          {preview.artUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={preview.artUrl} alt="" className="h-8 w-8 rounded-full object-cover" />
          ) : null}
          <span className="min-w-0">
            <span className="block truncate text-white">{preview.title}</span>
            {preview.artist ? <span className="block truncate text-zinc-400">{preview.artist}</span> : null}
          </span>
        </p>
      ) : null}
    </div>
  )
}
