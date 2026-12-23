'use client'

import { useEffect, useState } from 'react'

type Host = { id: string; slug: string; name: string; brandSlug: string | null; logoUrl: string | null; description: string | null; websiteUrl: string | null; supportEmail: string | null; active: boolean }
const blank: Host = { id: '', slug: '', name: '', brandSlug: '', logoUrl: '', description: '', websiteUrl: '', supportEmail: 'tickets@lovenrnb.com', active: true }

export default function HostsAdmin() {
  const [hosts, setHosts] = useState<Host[] | null>(null)
  const [edit, setEdit] = useState<Host | null>(null)
  const [msg, setMsg] = useState<string | null>(null)

  async function load() {
    const r = await fetch('/api/admin/hosts')
    if (r.ok) setHosts(((await r.json()) as { hosts: Host[] }).hosts)
  }
  useEffect(() => { void load() }, [])

  async function save() {
    if (!edit) return
    setMsg(null)
    const r = await fetch('/api/admin/hosts', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ...edit, id: edit.id || null }) })
    const d = (await r.json().catch(() => ({}))) as { error?: string }
    if (!r.ok) return setMsg(d.error ?? 'Could not save')
    setEdit(null)
    await load()
  }

  const field = (k: keyof Host, label: string, placeholder = '') => (
    <label className="block text-xs text-zinc-400">{label}
      <input value={String(edit?.[k] ?? '')} placeholder={placeholder} onChange={(e) => setEdit((h) => (h ? { ...h, [k]: e.target.value } : h))} className="mt-1 block w-full rounded-lg border border-zinc-700 bg-zinc-900 px-3 py-2 text-sm text-white" />
    </label>
  )

  return (
    <div className="mx-auto max-w-3xl px-4 py-6 text-white">
      <h1 className="text-2xl font-bold">Event hosts</h1>
      <p className="mb-5 mt-1 text-sm text-zinc-400">Who an event is “Hosted by” (DJEZE &amp; Friends, Fifty Hospitality, Off The Wall …). Tickets are always sold through LoveNRnB. Add new hosts here — no code change needed.</p>
      {hosts === null ? <p className="text-sm text-zinc-500">Loading…</p> : hosts.length === 0 ? (
        <p className="mb-4 rounded-lg border border-amber-700 bg-amber-950/40 px-3 py-2 text-sm text-amber-200">No hosts yet. Run prisma/migrations/20261224000000_event_hosts/migration.sql in Neon — it creates LoveNRnB, DJEZE &amp; Friends, Fifty Hospitality, Off The Wall and CloseQuarterz.</p>
      ) : (
        <ul className="mb-5 divide-y divide-zinc-800 rounded-xl border border-zinc-800">
          {hosts.map((h) => (
            <li key={h.id} className="flex items-center justify-between px-4 py-3">
              <div><p className="font-semibold">{h.name}{!h.active && <span className="ml-2 text-xs text-red-400">inactive</span>}</p><p className="text-xs text-zinc-500">/{h.slug}{h.websiteUrl ? ` · ${h.websiteUrl}` : ''}</p></div>
              <button onClick={() => setEdit({ ...h })} className="rounded-lg border border-zinc-700 px-3 py-1.5 text-xs">Edit</button>
            </li>
          ))}
        </ul>
      )}
      {edit ? (
        <div className="space-y-3 rounded-xl border border-zinc-800 bg-zinc-900/60 p-4">
          {field('name', 'Name', 'DJEZE & Friends')}
          {field('slug', 'Link name (optional)', 'djeze-and-friends')}
          {field('logoUrl', 'Logo URL (https)')}
          {field('websiteUrl', 'Website (https)')}
          {field('supportEmail', 'Support email')}
          {field('brandSlug', 'Brand (optional)', 'djeze')}
          <label className="block text-xs text-zinc-400">Description
            <textarea value={edit.description ?? ''} onChange={(e) => setEdit({ ...edit, description: e.target.value })} className="mt-1 block w-full rounded-lg border border-zinc-700 bg-zinc-900 px-3 py-2 text-sm text-white" rows={3} />
          </label>
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={edit.active} onChange={(e) => setEdit({ ...edit, active: e.target.checked })} /> Active</label>
          <div className="flex items-center gap-3">
            <button onClick={save} className="rounded-lg bg-white px-4 py-2 text-sm font-semibold text-black">Save host</button>
            <button onClick={() => setEdit(null)} className="text-sm text-zinc-400">Cancel</button>
            {msg && <span className="text-xs text-red-400">{msg}</span>}
          </div>
        </div>
      ) : (
        <button onClick={() => setEdit({ ...blank })} className="rounded-lg bg-white px-4 py-2 text-sm font-semibold text-black">New host</button>
      )}
    </div>
  )
}
