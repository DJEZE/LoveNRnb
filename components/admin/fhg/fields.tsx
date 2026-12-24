'use client'

import { useState, useTransition, type ReactNode } from 'react'
import { put } from '@vercel/blob/client'
import { MultiImageUpload } from '@/components/admin/MultiImageUpload'
import type { Result } from '@/lib/fhg/admin-actions'

export const input = 'mt-1 block w-full rounded-lg border border-zinc-700 bg-zinc-900 px-3 py-2 text-sm text-white'
export const btn = 'inline-flex min-h-10 items-center rounded-lg bg-white px-4 text-sm font-semibold text-black disabled:opacity-50'
export const btn2 = 'inline-flex min-h-10 items-center rounded-lg border border-zinc-600 px-3 text-sm text-white hover:border-white disabled:opacity-50'

export function Card({ title, note, children }: { title: string; note?: string; children: ReactNode }) {
  return <section className="mb-6 rounded-xl border border-zinc-800 bg-zinc-900/60 p-4 sm:p-5"><h2 className="text-base font-semibold">{title}</h2>{note ? <p className="mt-1 max-w-2xl text-sm text-zinc-400">{note}</p> : null}<div className="mt-4">{children}</div></section>
}
export function useSave() {
  const [busy, start] = useTransition()
  const [msg, setMsg] = useState<Result | null>(null)
  const run = (work: () => Promise<Result>, then?: () => void) => { setMsg(null); start(async () => { const r = await work().catch(() => ({ ok: false, message: 'Could not reach the server. Try again.' })); setMsg(r); if (r.ok) then?.() }) }
  return { busy, msg, run }
}
export const Note = ({ msg }: { msg: Result | null }) => msg ? <p role="status" className={`text-sm ${msg.ok ? 'text-emerald-300' : 'text-red-300'}`}>{msg.message}</p> : null
export const Text = ({ label, value, onChange, area, type = 'text', hint }: { label: string; value: string; onChange: (v: string) => void; area?: boolean; type?: string; hint?: string }) => (
  <label className="block text-sm text-zinc-300">{label}{area ? <textarea rows={3} value={value} onChange={(e) => onChange(e.target.value)} className={input} /> : <input type={type} value={value} onChange={(e) => onChange(e.target.value)} className={input} />}{hint ? <span className="mt-1 block text-xs text-zinc-500">{hint}</span> : null}</label>
)
export const Choice = ({ label, value, onChange, options }: { label: string; value: string; onChange: (v: string) => void; options: (readonly [string, string])[] }) => (
  <label className="block text-sm text-zinc-300">{label}<select value={value} onChange={(e) => onChange(e.target.value)} className={input}>{options.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></label>
)
export const Tick = ({ label, value, onChange }: { label: string; value: boolean; onChange: (v: boolean) => void }) => <label className="flex min-h-10 items-center gap-2 text-sm text-zinc-200"><input type="checkbox" checked={value} onChange={(e) => onChange(e.target.checked)} className="h-4 w-4 rounded" />{label}</label>

/** Drag to reorder with a mouse, or use the arrows on a phone or keyboard. */
export function Sortable<T>({ items, id, onChange, render, grid }: { items: T[]; id: (t: T) => string; onChange: (next: T[]) => void; render: (t: T, i: number) => ReactNode; grid?: boolean }) {
  const [from, setFrom] = useState<number | null>(null)
  const move = (a: number, b: number) => { if (b < 0 || b >= items.length || a === b) return; const next = [...items]; const [x] = next.splice(a, 1); next.splice(b, 0, x); onChange(next) }
  return (
    <ul className={grid ? 'grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4' : 'space-y-2'}>
      {items.map((t, i) => (
        <li key={id(t)} draggable onDragStart={(e) => { setFrom(i); e.dataTransfer.effectAllowed = 'move' }} onDragOver={(e) => e.preventDefault()} onDrop={(e) => { e.preventDefault(); if (from !== null) move(from, i); setFrom(null) }} onDragEnd={() => setFrom(null)}
          className={`rounded-lg border border-zinc-800 bg-zinc-950 p-2 ${from === i ? 'opacity-40' : ''} ${grid ? '' : 'flex items-center gap-3'}`}>
          <div className="min-w-0 flex-1">{render(t, i)}</div>
          <div className={`flex gap-1 ${grid ? 'mt-2' : ''}`}><button type="button" aria-label="Move earlier" disabled={i === 0} onClick={() => move(i, i - 1)} className="h-9 w-9 rounded border border-zinc-700 text-sm disabled:opacity-30">{grid ? '←' : '↑'}</button><button type="button" aria-label="Move later" disabled={i === items.length - 1} onClick={() => move(i, i + 1)} className="h-9 w-9 rounded border border-zinc-700 text-sm disabled:opacity-30">{grid ? '→' : '↓'}</button></div>
        </li>
      ))}
    </ul>
  )
}

export type LibPhoto = { src: string; alt: string }
/** One picture: from the library, or a new upload. */
export function ImageField({ label, value, onChange, library, allowEmpty }: { label: string; value: string; onChange: (v: string) => void; library: LibPhoto[]; allowEmpty?: boolean }) {
  const [open, setOpen] = useState<'library' | 'upload' | null>(null)
  return (
    <div>
      <p className="text-sm text-zinc-300">{label}</p>
      <div className="mt-2 flex items-start gap-3">
        {value ? (/* eslint-disable-next-line @next/next/no-img-element */ <img src={value} alt="" loading="lazy" className="h-24 w-32 rounded-lg bg-zinc-800 object-contain" />) : <div className="flex h-24 w-32 items-center justify-center rounded-lg bg-zinc-800 text-xs text-zinc-400">Original</div>}
        <div className="flex flex-wrap gap-2">
          <button type="button" className={btn2} onClick={() => setOpen(open === 'library' ? null : 'library')}>Choose from library</button>
          <button type="button" className={btn2} onClick={() => setOpen(open === 'upload' ? null : 'upload')}>Upload new</button>
          {allowEmpty && value ? <button type="button" className={btn2} onClick={() => onChange('')}>Use original</button> : null}
        </div>
      </div>
      {open === 'library' ? <PhotoPicker library={library} onPick={(src) => { onChange(src); setOpen(null) }} /> : null}
      {open === 'upload' ? <div className="mt-3 max-w-sm"><MultiImageUpload label="New picture" images={[]} onChange={(x) => { if (x.length) { onChange(x[x.length - 1]); setOpen(null) } }} /></div> : null}
    </div>
  )
}
export function PhotoPicker({ library, onPick }: { library: LibPhoto[]; onPick: (src: string) => void }) {
  return <div className="mt-3 grid max-h-80 grid-cols-3 gap-2 overflow-y-auto rounded-lg border border-zinc-800 p-2 sm:grid-cols-6">{library.map((p) => <button key={p.src} type="button" onClick={() => onPick(p.src)} title={p.alt} className="aspect-square overflow-hidden rounded bg-zinc-800">{/* eslint-disable-next-line @next/next/no-img-element */}<img src={thumb(p.src)} alt={p.alt} loading="lazy" className="h-full w-full object-cover" /></button>)}</div>
}
/** Small copy of a photo for admin grids. */
export const thumb = (src: string) => (src.startsWith('/') || src.includes('.public.blob.vercel-storage.com/') ? `/_next/image?url=${encodeURIComponent(src)}&w=384&q=75` : src)

/** Video or PDF upload, or a pasted https link. */
export function FileField({ label, value, onChange, accept, hint }: { label: string; value: string; onChange: (v: string) => void; accept: 'video' | 'pdf'; hint?: string }) {
  const [state, setState] = useState<string | null>(null)
  async function upload(file: File) {
    const ext = file.type === 'application/pdf' ? 'pdf' : file.type === 'video/webm' ? 'webm' : file.type === 'video/mp4' ? 'mp4' : null
    if (!ext || (accept === 'pdf') !== (ext === 'pdf')) return setState(accept === 'pdf' ? 'Choose a PDF' : 'Choose an MP4 or WebM video')
    setState('Uploading')
    try {
      const pathname = `fifty/${crypto.randomUUID()}.${ext}`
      const res = await fetch('/api/admin/fifty-upload', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ type: 'blob.generate-client-token', payload: { pathname, clientPayload: null, multipart: true } }) })
      const t = (await res.json().catch(() => ({}))) as { clientToken?: string; error?: string }
      if (!t.clientToken) return setState(t.error ?? 'Upload failed')
      const blob = await put(pathname, file, { access: 'public', token: t.clientToken, contentType: file.type, multipart: true, onUploadProgress: (p) => setState(`Uploading ${Math.round(p.percentage)}%`) })
      onChange(blob.url); setState('Uploaded. Save to publish it.')
    } catch { setState('Upload failed. Try again.') }
  }
  return (
    <div>
      <Text label={label} value={value} onChange={onChange} hint={hint} />
      <label className={`${btn2} mt-2 cursor-pointer`}>Upload {accept === 'pdf' ? 'PDF' : 'video'}<input type="file" accept={accept === 'pdf' ? 'application/pdf' : 'video/mp4,video/webm'} className="sr-only" onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) void upload(f) }} /></label>
      {state ? <p role="status" className="mt-1 text-sm text-zinc-400">{state}</p> : null}
    </div>
  )
}
