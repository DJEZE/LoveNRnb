'use client'

import Link from 'next/link'
import { useEffect, useState } from 'react'
import { BRAND_SITE_KEYS, BRAND_SITE_LABEL } from '@/lib/hosts/label'

type Host = { id: string; name: string; active: boolean }
type Current = { primary: { id: string; name: string } | null; cohosts: { id: string; name: string }[] }

/** "Hosted by" for one event: one primary host plus optional co-hosts. Hosts are managed at /admin/hosts. */
export function EventHostsEditor({ eventId }: { eventId: string }) {
  const [ready, setReady] = useState<boolean | null>(null)
  const [hosts, setHosts] = useState<Host[]>([])
  const [primary, setPrimary] = useState('')
  const [cohosts, setCohosts] = useState<string[]>([])
  const [shownName, setShownName] = useState<string | null>(null)
  const [extraSites, setExtraSites] = useState<string[]>([])
  const [sites, setSites] = useState<string[]>([])
  const [msg, setMsg] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    void fetch(`/api/admin/events/${eventId}/hosts`).then(async (r) => {
      if (!r.ok) return
      const d = (await r.json()) as { ready: boolean; hosts: Host[]; current: Current; shown: Current; extraSites?: string[]; sites?: string[] }
      setReady(d.ready)
      setHosts(d.hosts)
      setPrimary(d.current.primary?.id ?? '')
      setCohosts(d.current.cohosts.map((c) => c.id))
      setShownName(d.shown.primary?.name ?? null)
      setExtraSites(d.extraSites ?? [])
      setSites(d.sites ?? [])
    })
  }, [eventId])

  async function save() {
    setSaving(true)
    setMsg(null)
    const r = await fetch(`/api/admin/events/${eventId}/hosts`, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ primaryId: primary || null, cohostIds: cohosts, extraSites }) })
    const d = (await r.json().catch(() => ({}))) as { error?: string; current?: Current; sites?: string[] }
    setSaving(false)
    if (!r.ok) return setMsg(d.error ?? 'Could not save')
    setShownName(d.current?.primary?.name ?? null)
    setSites(d.sites ?? [])
    setMsg('Saved')
  }

  if (ready === null) return null
  return (
    <section className="mt-6 rounded-xl border border-zinc-800 bg-zinc-900/60 p-4">
      <div className="mb-3 flex items-center justify-between">
        <h3 className="text-sm font-semibold text-white">Hosted by</h3>
        <Link href="/admin/hosts" className="text-xs text-zinc-400 underline">Manage hosts</Link>
      </div>
      {!ready ? (
        <p className="text-sm text-amber-300">Run prisma/migrations/20261224000000_event_hosts/migration.sql in Neon to turn on hosts. Until then the page shows {shownName ?? 'no host'}.</p>
      ) : (
        <>
          <label className="block text-xs text-zinc-400">Primary host (shown as “Hosted by”)
            <select value={primary} onChange={(e) => setPrimary(e.target.value)} className="mt-1 block w-full rounded-lg border border-zinc-700 bg-zinc-900 px-3 py-2 text-sm text-white">
              <option value="">— Pick a host —</option>
              {hosts.filter((h) => h.active || h.id === primary).map((h) => <option key={h.id} value={h.id}>{h.name}</option>)}
            </select>
          </label>
          <p className="mt-3 text-xs text-zinc-400">Co-hosts (optional)</p>
          <div className="mt-1 flex flex-wrap gap-2">
            {hosts.filter((h) => h.id !== primary && (h.active || cohosts.includes(h.id))).map((h) => (
              <label key={h.id} className={`cursor-pointer rounded-full border px-3 py-1 text-xs ${cohosts.includes(h.id) ? 'border-white bg-white text-black' : 'border-zinc-700 text-zinc-300'}`}>
                <input type="checkbox" className="sr-only" checked={cohosts.includes(h.id)} onChange={(e) => setCohosts((c) => (e.target.checked ? [...c, h.id] : c.filter((x) => x !== h.id)))} />
                {h.name}
              </label>
            ))}
          </div>
          <p className="mt-4 text-xs text-zinc-400">Also list on (hosts&apos; own sites are automatic; lovenrnb.com lists every event)</p>
          <div className="mt-1 flex flex-wrap gap-2">
            {BRAND_SITE_KEYS.map((k) => (
              <label key={k} className={`cursor-pointer rounded-full border px-3 py-1 text-xs ${extraSites.includes(k) ? 'border-white bg-white text-black' : 'border-zinc-700 text-zinc-300'}`}>
                <input type="checkbox" className="sr-only" checked={extraSites.includes(k)} onChange={(e) => setExtraSites((c) => (e.target.checked ? [...c, k] : c.filter((x) => x !== k)))} />
                {BRAND_SITE_LABEL[k]}
              </label>
            ))}
          </div>
          {sites.length > 0 && <p className="mt-2 text-xs text-zinc-500">Listed on: lovenrnb.com, {sites.map((k) => BRAND_SITE_LABEL[k as keyof typeof BRAND_SITE_LABEL] ?? k).join(', ')}</p>}
          <div className="mt-3 flex items-center gap-3">
            <button type="button" onClick={save} disabled={saving} className="rounded-lg bg-white px-4 py-2 text-sm font-semibold text-black disabled:opacity-50">{saving ? 'Saving…' : 'Save hosts'}</button>
            {msg && <span className="text-xs text-zinc-400">{msg}</span>}
          </div>
          <p className="mt-3 rounded-lg bg-black/40 px-3 py-2 text-xs text-zinc-300">
            Customers see: <strong className="text-white">{shownName ? `Hosted by ${shownName}` : 'No host — this event can’t be published'}</strong> · Powered by LoveNRnB
          </p>
        </>
      )}
    </section>
  )
}
