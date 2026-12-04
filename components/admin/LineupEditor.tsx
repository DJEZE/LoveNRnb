'use client'

import { useState } from 'react'
import { put } from '@vercel/blob/client'

type Performer = {
  id: string
  name: string
  role: string
  photoUrl: string | null
  linkUrl: string | null
  sortOrder: number
}

const ALLOWED = ['image/jpeg', 'image/png', 'image/webp', 'image/gif']

async function uploadPhoto(file: File): Promise<string> {
  if (!ALLOWED.includes(file.type)) throw new Error('Only JPEG, PNG, WebP, or GIF images are accepted.')
  if (file.size > 10 * 1024 * 1024) throw new Error('That photo is over 10 MB.')
  const ext = file.type === 'image/png' ? 'png' : file.type === 'image/webp' ? 'webp' : file.type === 'image/gif' ? 'gif' : 'jpg'
  const pathname = `events/${crypto.randomUUID()}.${ext}`
  const tokenRes = await fetch('/api/admin/upload', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ type: 'blob.generate-client-token', payload: { pathname, clientPayload: null, multipart: false } }),
  })
  const tokenBody = await tokenRes.json().catch(() => ({})) as { clientToken?: string; error?: string }
  if (!tokenRes.ok || !tokenBody.clientToken) throw new Error(tokenBody.error ?? 'Upload failed.')
  const blob = await put(pathname, file, { access: 'public', token: tokenBody.clientToken, contentType: file.type })
  return blob.url
}

export function LineupEditor({ eventId, initial }: { eventId: string; initial: Performer[] }) {
  const [rows, setRows] = useState(initial)
  const [name, setName] = useState('')
  const [role, setRole] = useState('')
  const [linkUrl, setLinkUrl] = useState('')
  const [photoUrl, setPhotoUrl] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [editing, setEditing] = useState<string | null>(null)

  async function reload(next?: Performer[]) {
    if (next) {
      setRows(next)
      return
    }
    const res = await fetch(`/api/admin/events/${eventId}`)
    if (!res.ok) return
    const event = await res.json() as { performers?: Performer[] }
    setRows(event.performers ?? [])
  }

  async function save(id?: string) {
    setError(null)
    const payload = { name, role, linkUrl, photoUrl, eventId }
    const res = await fetch(id ? `/api/admin/performers/${id}` : '/api/admin/performers', {
      method: id ? 'PATCH' : 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(payload),
    })
    const body = await res.json().catch(() => ({})) as { error?: string }
    if (!res.ok) {
      setError(body.error ?? 'Could not save that performer')
      return
    }
    setName('')
    setRole('')
    setLinkUrl('')
    setPhotoUrl(null)
    setEditing(null)
    await reload()
  }

  async function remove(id: string) {
    await fetch(`/api/admin/performers/${id}`, { method: 'DELETE' })
    await reload()
  }

  async function move(index: number, direction: -1 | 1) {
    const next = [...rows]
    const target = index + direction
    if (target < 0 || target >= next.length) return
    const [item] = next.splice(index, 1)
    next.splice(target, 0, item)
    setRows(next)
    await fetch('/api/admin/performers/reorder', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ eventId, ids: next.map((row) => row.id) }),
    })
  }

  function beginEdit(row: Performer) {
    setEditing(row.id)
    setName(row.name)
    setRole(row.role)
    setLinkUrl(row.linkUrl ?? '')
    setPhotoUrl(row.photoUrl)
  }

  return (
    <section className="mt-8 max-w-xl border border-zinc-800 p-4">
      <h2 className="text-sm font-semibold text-white">Lineup</h2>
      <ul className="mt-3 space-y-2">
        {rows.map((row, index) => (
          <li key={row.id} className="flex items-center gap-3 border border-zinc-800 p-2">
            <span className="h-12 w-12 shrink-0 overflow-hidden bg-zinc-900">
              {row.photoUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={row.photoUrl} alt="" className="h-full w-full object-cover" />
              ) : null}
            </span>
            <span className="min-w-0 flex-1">
              <span className="block text-sm text-white">{row.name}</span>
              <span className="block text-xs text-zinc-500">{row.role}</span>
            </span>
            <button type="button" onClick={() => void move(index, -1)} className="text-xs text-zinc-400" aria-label={`Move ${row.name} up`}>Up</button>
            <button type="button" onClick={() => void move(index, 1)} className="text-xs text-zinc-400" aria-label={`Move ${row.name} down`}>Down</button>
            <button type="button" onClick={() => beginEdit(row)} className="text-xs text-white">Edit</button>
            <button type="button" onClick={() => void remove(row.id)} className="text-xs text-red-400">Remove</button>
          </li>
        ))}
      </ul>
      <form
        className="mt-4 space-y-2"
        onSubmit={(event) => {
          event.preventDefault()
          void save(editing ?? undefined)
        }}
      >
        <div className="flex items-center gap-3">
          <span className="h-16 w-16 overflow-hidden bg-zinc-900">
            {photoUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={photoUrl} alt="" className="h-full w-full object-cover" />
            ) : null}
          </span>
          <label className="text-xs text-zinc-400">
            Photo
            <input
              type="file"
              accept="image/jpeg,image/png,image/webp,image/gif"
              className="mt-1 block text-xs text-white"
              onChange={(event) => {
                const file = event.target.files?.[0]
                if (!file) return
                void uploadPhoto(file).then(setPhotoUrl).catch((err: unknown) => {
                  setError(err instanceof Error ? err.message : 'Upload failed')
                })
              }}
            />
          </label>
        </div>
        <input value={name} onChange={(event) => setName(event.target.value)} placeholder="Name" aria-label="Performer name" className="w-full border border-zinc-700 bg-zinc-900 px-3 py-2 text-sm text-white" />
        <input value={role} onChange={(event) => setRole(event.target.value)} placeholder="Role, such as DJ or Host" aria-label="Performer role" className="w-full border border-zinc-700 bg-zinc-900 px-3 py-2 text-sm text-white" />
        <input value={linkUrl} onChange={(event) => setLinkUrl(event.target.value)} placeholder="Link (optional)" aria-label="Performer link" className="w-full border border-zinc-700 bg-zinc-900 px-3 py-2 text-sm text-white" />
        {error ? <p className="text-sm text-red-400">{error}</p> : null}
        <button type="submit" className="bg-white px-4 py-2 text-sm font-semibold text-black">{editing ? 'Save performer' : 'Add to lineup'}</button>
      </form>
    </section>
  )
}
