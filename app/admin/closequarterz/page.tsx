'use client'

import { useEffect, useState, useCallback } from 'react'
import type { CQCategory } from '@prisma/client'

type Video = {
  id: string
  youtubeId: string
  title: string
  thumbnailUrl: string | null
  viewCount: number | null
  durationSecs: number | null
  publishedAt: string | null
  isPublished: boolean
  isFeatured: boolean
  isShort: boolean
  category: CQCategory | null
  artistName: string | null
  genre: string | null
  secondaryGenres: string[]
  instagramUrl: string | null
  suggestedArtist: string | null
  suggestedCategory: CQCategory | null
  lastSyncedAt: string | null
}

function fmtViews(n: number | null) {
  if (!n) return '—'
  if (n >= 1000) return `${(n / 1000).toFixed(1)}k`
  return String(n)
}

function fmtDuration(secs: number | null) {
  if (!secs) return '—'
  const m = Math.floor(secs / 60)
  const s = secs % 60
  return `${m}:${String(s).padStart(2, '0')}`
}

export default function AdminCloseQuarterzPage() {
  const [videos, setVideos] = useState<Video[]>([])
  const [filter, setFilter] = useState<'all' | 'needs_review' | 'published'>('needs_review')
  const [syncing, setSyncing] = useState(false)
  const [syncResult, setSyncResult] = useState<string | null>(null)
  const [editing, setEditing] = useState<Video | null>(null)
  const [saving, setSaving] = useState(false)

  const load = useCallback(async () => {
    const res = await fetch(`/api/admin/closequarterz/videos?filter=${filter}`)
    const data = await res.json()
    setVideos(data.videos ?? [])
  }, [filter])

  useEffect(() => { load() }, [load])

  async function handleSync() {
    setSyncing(true)
    setSyncResult(null)
    try {
      const res = await fetch('/api/admin/closequarterz/sync', { method: 'POST' })
      const data = await res.json()
      if (data.ok) {
        setSyncResult(`✓ Imported ${data.imported} new · Updated ${data.updated} · ${data.errors?.length ?? 0} errors`)
        await load()
      } else {
        setSyncResult(`Error: ${data.error}`)
      }
    } finally {
      setSyncing(false)
    }
  }

  async function handleSave() {
    if (!editing) return
    setSaving(true)
    try {
      await fetch(`/api/admin/closequarterz/videos/${editing.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          artistName: editing.artistName || null,
          genre: editing.genre || null,
          secondaryGenres: editing.secondaryGenres,
          category: editing.category,
          instagramUrl: editing.instagramUrl || null,
          isFeatured: editing.isFeatured,
          isPublished: editing.isPublished,
          isShort: editing.isShort,
        }),
      })
      setEditing(null)
      await load()
    } finally {
      setSaving(false)
    }
  }

  const GENRES = ['R&B', 'Hip-Hop', 'Afrobeats', 'Soul', 'Electronic', 'Jazz', 'Dancehall', 'Pop', 'Rock', 'Other']

  return (
    <div className="p-6 max-w-7xl mx-auto text-white">
      {/* Header */}
      <div className="flex items-center justify-between mb-6 gap-4 flex-wrap">
        <div>
          <h1 className="text-2xl font-bold text-white">Close Quarterz</h1>
          <p className="text-sm text-zinc-400 mt-1">Manage videos from @closequarterz1</p>
        </div>
        <div className="flex items-center gap-3">
          {syncResult && <span className="text-sm text-zinc-300">{syncResult}</span>}
          <button
            onClick={handleSync}
            disabled={syncing}
            className="px-4 py-2 bg-white text-black text-sm font-medium rounded hover:bg-zinc-200 disabled:opacity-50"
          >
            {syncing ? 'Syncing…' : '↻ Sync YouTube'}
          </button>
        </div>
      </div>

      {/* Filter tabs */}
      <div className="flex gap-1 mb-6 border-b border-zinc-800">
        {(['needs_review', 'published', 'all'] as const).map(f => (
          <button
            key={f}
            onClick={() => setFilter(f)}
            className={`px-4 py-2 text-sm font-medium border-b-2 -mb-px transition-colors ${
              filter === f ? 'border-white text-white' : 'border-transparent text-zinc-500 hover:text-zinc-200'
            }`}
          >
            {f === 'needs_review' ? 'Needs Review' : f === 'published' ? 'Published' : 'All'}
          </button>
        ))}
        <span className="ml-auto text-sm text-zinc-500 py-2">{videos.length} videos</span>
      </div>

      {/* Video table */}
      <div className="space-y-2">
        {videos.length === 0 && (
          <p className="text-sm text-zinc-500 py-8 text-center">
            {filter === 'needs_review' ? 'No videos pending review. Run a sync to import from YouTube.' : 'No videos.'}
          </p>
        )}
        {videos.map(v => (
          <div key={v.id} className="flex items-center gap-4 border border-zinc-800 rounded-lg p-3 hover:bg-zinc-900">
            {v.thumbnailUrl ? (
              <img src={v.thumbnailUrl} alt="" className="w-24 h-14 object-cover rounded flex-shrink-0" />
            ) : (
              <div className="w-24 h-14 bg-zinc-800 rounded flex-shrink-0" />
            )}

            <div className="flex-1 min-w-0">
              <p className="text-sm font-medium text-white truncate">{v.title}</p>
              <div className="flex items-center gap-3 mt-1 flex-wrap">
                <span className="text-xs text-zinc-500">{fmtViews(v.viewCount)} views</span>
                <span className="text-xs text-zinc-500">{fmtDuration(v.durationSecs)}</span>
                {v.artistName && <span className="text-xs bg-blue-900/50 text-blue-300 px-2 py-0.5 rounded">{v.artistName}</span>}
                {v.category && <span className="text-xs bg-purple-900/50 text-purple-300 px-2 py-0.5 rounded">{v.category === 'artist_session' ? 'Artist Session' : 'DJ Session'}</span>}
                {v.genre && <span className="text-xs bg-zinc-800 text-zinc-300 px-2 py-0.5 rounded">{v.genre}</span>}
                {!v.artistName && v.suggestedArtist && (
                  <span className="text-xs text-amber-400">Suggested: {v.suggestedArtist}</span>
                )}
                {v.isShort && <span className="text-xs bg-yellow-900/50 text-yellow-300 px-2 py-0.5 rounded">Short</span>}
                {v.isPublished && <span className="text-xs bg-green-900/50 text-green-300 px-2 py-0.5 rounded">Published</span>}
                {v.isFeatured && <span className="text-xs bg-orange-900/50 text-orange-300 px-2 py-0.5 rounded">Featured</span>}
              </div>
            </div>

            <div className="flex items-center gap-2 flex-shrink-0">
              <a
                href={`https://youtube.com/watch?v=${v.youtubeId}`}
                target="_blank"
                rel="noopener noreferrer"
                className="text-xs text-zinc-500 hover:text-zinc-200"
              >
                ▶ YT
              </a>
              <button
                onClick={() => setEditing({ ...v })}
                className="px-3 py-1 text-xs border border-zinc-700 rounded hover:border-zinc-400 text-zinc-300 hover:text-white"
              >
                Edit
              </button>
            </div>
          </div>
        ))}
      </div>

      {/* Edit modal */}
      {editing && (
        <div className="fixed inset-0 bg-black/70 z-50 flex items-center justify-center p-4" onClick={() => setEditing(null)}>
          <div className="bg-zinc-900 border border-zinc-700 rounded-xl shadow-xl w-full max-w-lg p-6" onClick={e => e.stopPropagation()}>
            <h2 className="font-semibold mb-1 text-sm text-white truncate">{editing.title}</h2>
            <p className="text-xs text-zinc-500 mb-5">{fmtViews(editing.viewCount)} views · {fmtDuration(editing.durationSecs)}</p>

            <div className="space-y-4">
              {/* Artist name */}
              <div>
                <label className="block text-xs font-medium text-zinc-400 mb-1">
                  Artist / DJ Name
                  {editing.suggestedArtist && !editing.artistName && (
                    <button
                      onClick={() => setEditing(e => e ? { ...e, artistName: e.suggestedArtist } : e)}
                      className="ml-2 text-amber-400 hover:underline"
                    >
                      Use suggested: {editing.suggestedArtist}
                    </button>
                  )}
                </label>
                <input
                  type="text"
                  value={editing.artistName ?? ''}
                  onChange={e => setEditing(v => v ? { ...v, artistName: e.target.value } : v)}
                  className="w-full bg-zinc-800 border border-zinc-700 rounded px-3 py-2 text-sm text-white placeholder-zinc-500 focus:outline-none focus:border-zinc-500"
                  placeholder="Artist or DJ name"
                />
              </div>

              {/* Category */}
              <div>
                <label className="block text-xs font-medium text-zinc-400 mb-1">Category</label>
                <div className="flex gap-2">
                  {(['artist_session', 'dj_session'] as CQCategory[]).map(c => (
                    <label key={c} className="flex-1 cursor-pointer">
                      <input
                        type="radio"
                        name="category"
                        value={c}
                        checked={editing.category === c}
                        onChange={() => setEditing(v => v ? { ...v, category: c } : v)}
                        className="sr-only peer"
                      />
                      <div className="border border-zinc-700 text-zinc-400 peer-checked:border-white peer-checked:bg-white peer-checked:text-black rounded px-3 py-2 text-xs text-center transition-colors">
                        {c === 'artist_session' ? 'Artist Session' : 'DJ Session'}
                      </div>
                    </label>
                  ))}
                </div>
              </div>

              {/* Genre */}
              <div>
                <label className="block text-xs font-medium text-zinc-400 mb-1">Primary Genre</label>
                <select
                  value={editing.genre ?? ''}
                  onChange={e => setEditing(v => v ? { ...v, genre: e.target.value || null } : v)}
                  className="w-full bg-zinc-800 border border-zinc-700 rounded px-3 py-2 text-sm text-white focus:outline-none focus:border-zinc-500"
                >
                  <option value="">Select genre</option>
                  {GENRES.map(g => <option key={g} value={g}>{g}</option>)}
                </select>
              </div>

              {/* Instagram */}
              <div>
                <label className="block text-xs font-medium text-zinc-400 mb-1">Artist Instagram URL</label>
                <input
                  type="url"
                  value={editing.instagramUrl ?? ''}
                  onChange={e => setEditing(v => v ? { ...v, instagramUrl: e.target.value } : v)}
                  className="w-full bg-zinc-800 border border-zinc-700 rounded px-3 py-2 text-sm text-white placeholder-zinc-500 focus:outline-none focus:border-zinc-500"
                  placeholder="https://instagram.com/..."
                />
              </div>

              {/* Toggles */}
              <div className="flex gap-6">
                {([
                  { key: 'isPublished', label: 'Published' },
                  { key: 'isFeatured', label: 'Featured' },
                  { key: 'isShort', label: 'Mark as Short (hide)' },
                ] as { key: keyof Video; label: string }[]).map(({ key, label }) => (
                  <label key={key} className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={!!editing[key]}
                      onChange={e => setEditing(v => v ? { ...v, [key]: e.target.checked } : v)}
                      className="rounded accent-white"
                    />
                    <span className="text-sm text-zinc-300">{label}</span>
                  </label>
                ))}
              </div>
            </div>

            <div className="flex gap-3 mt-6">
              <button
                onClick={handleSave}
                disabled={saving}
                className="flex-1 py-2 bg-white text-black text-sm font-medium rounded hover:bg-zinc-200 disabled:opacity-50"
              >
                {saving ? 'Saving…' : 'Save'}
              </button>
              <button onClick={() => setEditing(null)} className="px-4 py-2 border border-zinc-700 text-zinc-300 text-sm rounded hover:bg-zinc-800">
                Cancel
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
