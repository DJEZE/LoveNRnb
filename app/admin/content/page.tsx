'use client'

import Link from 'next/link'
import { useEffect, useState } from 'react'
import { MultiImageUpload } from '@/components/admin/MultiImageUpload'
import { CONTENT_KIND_LABEL, CONTENT_KINDS, CONTENT_SITE_LABEL, CONTENT_SITES, type ContentItem } from '@/lib/content/kinds'

type Draft = Omit<ContentItem, 'publishedAt'> & { id: string }
const blank: Draft = { id: '', sites: [], kind: 'recap', title: '', summary: '', body: '', imageUrls: [], videoUrl: '', linkUrl: '', eventId: null, published: true, sortOrder: 0 }
const input = 'mt-1 block w-full rounded-lg border border-zinc-700 bg-zinc-900 px-3 py-2 text-sm text-white'

export default function ContentAdmin() {
  const [items, setItems] = useState<ContentItem[] | null>(null)
  const [edit, setEdit] = useState<Draft | null>(null)
  const [msg, setMsg] = useState<string | null>(null)
  const [filter, setFilter] = useState<string>('all')

  async function load() {
    const r = await fetch('/api/admin/content')
    if (r.ok) setItems(((await r.json()) as { items: ContentItem[] }).items)
  }
  useEffect(() => { void load() }, [])

  async function save() {
    if (!edit) return
    setMsg(null)
    const r = await fetch('/api/admin/content', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ...edit, id: edit.id || null }) })
    const d = (await r.json().catch(() => ({}))) as { error?: string }
    if (!r.ok) return setMsg(d.error ?? 'Could not save')
    setEdit(null)
    await load()
  }

  async function remove(id: string) {
    if (!window.confirm('Delete this item from every site?')) return
    await fetch(`/api/admin/content?id=${encodeURIComponent(id)}`, { method: 'DELETE' })
    await load()
  }

  const shown = (items ?? []).filter((i) => filter === 'all' || i.sites.includes(filter as never))

  return (
    <div className="mx-auto max-w-4xl px-4 py-6 text-white">
      <h1 className="text-2xl font-bold">Website content</h1>
      <p className="mb-4 mt-1 text-sm text-zinc-400">Recaps, galleries, videos, sessions, articles, press and accomplishments. Publish one item to one or more brand websites.</p>
      <p className="mb-4 text-sm"><Link href="/admin/content/fifty-hospitality" className="underline underline-offset-4">Fifty Hospitality website: wording, photos, videos and inquiries</Link></p>
      <div className="mb-4 flex flex-wrap gap-2">
        {['all', ...CONTENT_SITES].map((s) => (
          <button key={s} onClick={() => setFilter(s)} className={`rounded-full px-3 py-1 text-xs ${filter === s ? 'bg-white text-black' : 'bg-zinc-900 text-zinc-300'}`}>{s === 'all' ? 'All sites' : CONTENT_SITE_LABEL[s as keyof typeof CONTENT_SITE_LABEL]}</button>
        ))}
      </div>

      {edit ? (
        <div className="mb-6 space-y-3 rounded-xl border border-zinc-800 bg-zinc-900/60 p-4">
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="text-xs text-zinc-400">Type
              <select value={edit.kind} onChange={(e) => setEdit({ ...edit, kind: e.target.value as Draft['kind'] })} className={input}>
                {CONTENT_KINDS.map((k) => <option key={k} value={k}>{CONTENT_KIND_LABEL[k]}</option>)}
              </select>
            </label>
            <label className="text-xs text-zinc-400">Title<input value={edit.title} onChange={(e) => setEdit({ ...edit, title: e.target.value })} className={input} /></label>
          </div>
          <div>
            <p className="text-xs text-zinc-400">Publish to</p>
            <div className="mt-1 flex flex-wrap gap-2">
              {CONTENT_SITES.map((s) => {
                const on = edit.sites.includes(s)
                return <button key={s} type="button" onClick={() => setEdit({ ...edit, sites: on ? edit.sites.filter((x) => x !== s) : [...edit.sites, s] })} className={`rounded-full border px-3 py-1 text-xs ${on ? 'border-white bg-white text-black' : 'border-zinc-700 text-zinc-300'}`}>{CONTENT_SITE_LABEL[s]}</button>
              })}
            </div>
          </div>
          <label className="block text-xs text-zinc-400">Short summary<input value={edit.summary ?? ''} onChange={(e) => setEdit({ ...edit, summary: e.target.value })} className={input} /></label>
          <label className="block text-xs text-zinc-400">Text (articles, recaps)<textarea rows={5} value={edit.body ?? ''} onChange={(e) => setEdit({ ...edit, body: e.target.value })} className={input} /></label>
          <MultiImageUpload images={edit.imageUrls} onChange={(imageUrls) => setEdit({ ...edit, imageUrls })} label="Photos" />
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="text-xs text-zinc-400">Video link (YouTube / Vimeo)<input value={edit.videoUrl ?? ''} onChange={(e) => setEdit({ ...edit, videoUrl: e.target.value })} placeholder="https://" className={input} /></label>
            <label className="text-xs text-zinc-400">Link (press article, etc.)<input value={edit.linkUrl ?? ''} onChange={(e) => setEdit({ ...edit, linkUrl: e.target.value })} placeholder="https://" className={input} /></label>
          </div>
          <div className="flex flex-wrap items-center gap-4">
            <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={edit.published} onChange={(e) => setEdit({ ...edit, published: e.target.checked })} /> Published</label>
            <label className="flex items-center gap-2 text-xs text-zinc-400">Pin order<input type="number" value={edit.sortOrder} onChange={(e) => setEdit({ ...edit, sortOrder: Number(e.target.value) })} className="w-20 rounded border border-zinc-700 bg-zinc-900 px-2 py-1 text-white" /></label>
          </div>
          <div className="flex items-center gap-3">
            <button onClick={save} className="rounded-lg bg-white px-4 py-2 text-sm font-semibold text-black">Save</button>
            <button onClick={() => setEdit(null)} className="text-sm text-zinc-400">Cancel</button>
            {msg && <span className="text-xs text-red-400">{msg}</span>}
          </div>
        </div>
      ) : (
        <button onClick={() => setEdit({ ...blank })} className="mb-6 rounded-lg bg-white px-4 py-2 text-sm font-semibold text-black">New item</button>
      )}

      {items === null ? <p className="text-sm text-zinc-500">Loading…</p> : shown.length === 0 ? (
        <p className="text-sm text-zinc-500">Nothing yet. If saving fails, run prisma/migrations/20261227000000_brand_content/migration.sql in Neon.</p>
      ) : (
        <ul className="divide-y divide-zinc-800 rounded-xl border border-zinc-800">
          {shown.map((i) => (
            <li key={i.id} className="flex items-center justify-between gap-3 px-4 py-3">
              <div className="min-w-0">
                <p className="truncate font-semibold">{i.title} {!i.published && <span className="ml-1 text-xs text-amber-400">draft</span>}</p>
                <p className="text-xs text-zinc-500">{CONTENT_KIND_LABEL[i.kind]} · {i.sites.map((s) => CONTENT_SITE_LABEL[s]).join(', ')}</p>
              </div>
              <div className="flex shrink-0 gap-2">
                <button onClick={() => setEdit({ ...i, summary: i.summary ?? '', body: i.body ?? '', videoUrl: i.videoUrl ?? '', linkUrl: i.linkUrl ?? '' })} className="rounded-lg border border-zinc-700 px-3 py-1.5 text-xs">Edit</button>
                <button onClick={() => remove(i.id)} className="rounded-lg border border-zinc-800 px-3 py-1.5 text-xs text-red-400">Delete</button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
