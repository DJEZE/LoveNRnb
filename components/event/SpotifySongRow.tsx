'use client'

import { useState } from 'react'
import { Pause, Play } from 'lucide-react'
import type { SpotifySongRowData } from '@/lib/spotify'

export function SpotifySongRow({ title, artist, artUrl, openUrl, embedUrl }: SpotifySongRowData) {
  const [playing, setPlaying] = useState(false)

  return (
    <div className="mt-4">
      <div className="flex items-center gap-3 rounded-2xl border border-white/10 bg-white/[0.04] px-3 py-2.5">
        <button
          type="button"
          aria-pressed={playing}
          aria-label={playing ? `Hide player for ${title}` : `Play ${title}`}
          onClick={() => setPlaying((open) => !open)}
          className={`relative flex h-11 w-11 shrink-0 items-center justify-center overflow-hidden rounded-full focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white ${artUrl ? 'text-white' : 'bg-white text-black'}`}
        >
          {artUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={artUrl} alt="" className="absolute inset-0 h-full w-full object-cover" />
          ) : null}
          <span className={`relative flex h-full w-full items-center justify-center ${artUrl ? 'bg-black/45' : ''}`}>
            {playing ? (
              <Pause size={16} fill="currentColor" strokeWidth={0} aria-hidden />
            ) : (
              <Play size={16} fill="currentColor" strokeWidth={0} className="translate-x-px" aria-hidden />
            )}
          </span>
        </button>
        <div className="min-w-0 flex-1">
          <p className="truncate font-body text-sm font-semibold text-white">{title}</p>
          {artist ? <p className="truncate font-body text-xs text-white/50">{artist}</p> : null}
        </div>
        <a
          href={openUrl}
          target="_blank"
          rel="noopener noreferrer"
          aria-label="Open in Spotify"
          className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
        >
          <SpotifyMark />
        </a>
      </div>
      {playing ? (
        <iframe
          src={embedUrl}
          title={`Spotify player: ${title}`}
          height={80}
          className="mt-3 h-20 w-full rounded-xl border-0"
          allow="autoplay; clipboard-write; encrypted-media; fullscreen; picture-in-picture"
          allowFullScreen
        />
      ) : null}
    </div>
  )
}

function SpotifyMark() {
  return (
    <svg viewBox="0 0 24 24" className="h-7 w-7" aria-hidden="true">
      <path
        fill="#1DB954"
        d="M12 0C5.4 0 0 5.4 0 12s5.4 12 12 12 12-5.4 12-12S18.66 0 12 0zm5.521 17.34c-.24.359-.66.48-1.021.24-2.82-1.74-6.36-2.101-10.561-1.141-.418.122-.779-.179-.899-.539-.12-.421.18-.78.54-.9 4.56-1.021 8.52-.6 11.64 1.32.42.18.479.659.301 1.02zm1.44-3.3c-.301.42-.841.6-1.262.3-3.239-1.98-8.159-2.58-11.939-1.38-.479.12-1.02-.12-1.14-.6-.12-.48.12-1.021.6-1.141C9.6 9.9 15 10.561 18.72 12.84c.361.181.54.78.241 1.2zm.12-3.36C15.24 8.4 8.82 8.16 5.16 9.301c-.6.179-1.2-.181-1.38-.721-.18-.601.18-1.2.72-1.381 4.26-1.26 11.28-1.02 15.721 1.621.539.3.719 1.02.419 1.56-.299.421-1.02.599-1.559.3z"
      />
    </svg>
  )
}
