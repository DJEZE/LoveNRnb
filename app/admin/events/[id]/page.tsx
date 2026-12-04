'use client'

import { useEffect, useState, type FormEvent } from 'react'
import { useParams } from 'next/navigation'
import Link from 'next/link'
import { formatCents } from '@/lib/tickets/money'

type Tier = {
  id: string
  name: string
  priceCents: number
  currency: string
  admits: number
  soldCount: number
  inventoryCap: number
  isActive: boolean
  visibility: string
  sortOrder: number
}

type Order = {
  id: string
  publicNumber: string
  name: string
  email: string
  status: string
  totalCents: number
  createdAt: string
}

type Analytics = {
  ticketsSold: number
  totalAdmissions: number
  grossRevenueCents: number
  netRevenueCents: number
  refundedCents: number
  checkIns: number
  remainingCapacity: number
  byTier: { id: string; name: string; sold: number; capacity: number; remaining: number; checkedIn: number }[]
}

type Event = {
  id: string
  name: string
  slug: string
  description: string
  status: string
  salesMode: string
  startsAt: string
  doorsAt: string
  agePolicy: string
  dresscode: string | null
  heroImageUrl: string | null
  admissionCap: number | null
  venue: { name: string; city: string; state: string } | null
  ticketTypes: Tier[]
}

type Tab = 'details' | 'tickets' | 'orders' | 'analytics' | 'checkin'

export default function AdminEventPage() {
  const { id } = useParams() as { id: string }
  const [tab, setTab] = useState<Tab>('details')
  const [event, setEvent] = useState<Event | null>(null)
  const [orders, setOrders] = useState<Order[]>([])
  const [analytics, setAnalytics] = useState<Analytics | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    fetch(`/api/admin/events/${id}`)
      .then((r) => r.json())
      .then((data: Event) => { setEvent(data); setLoading(false) })
      .catch(() => { setError('Failed to load event'); setLoading(false) })
  }, [id])

  useEffect(() => {
    if (tab === 'orders' && orders.length === 0) {
      fetch(`/api/admin/orders?eventId=${id}`)
        .then((r) => r.json())
        .then((data: Order[]) => setOrders(data))
        .catch(() => {})
    }
    if (tab === 'analytics' && !analytics) {
      fetch(`/api/admin/analytics/${id}`)
        .then((r) => r.json())
        .then((data: Analytics) => setAnalytics(data))
        .catch(() => {})
    }
  }, [tab, id, orders.length, analytics])

  if (loading) return <div className="p-8 text-zinc-400 text-sm">Loading…</div>
  if (error || !event) return <div className="p-8 text-red-400 text-sm">{error ?? 'Not found'}</div>

  const TABS: { key: Tab; label: string }[] = [
    { key: 'details', label: 'Details' },
    { key: 'tickets', label: 'Tickets' },
    { key: 'orders', label: 'Orders' },
    { key: 'analytics', label: 'Analytics' },
    { key: 'checkin', label: 'Check-In' },
  ]

  return (
    <div className="p-8">
      <div className="flex items-center gap-4 mb-6">
        <Link href="/admin/events" className="text-zinc-500 text-sm hover:text-white">← Events</Link>
        <h1 className="text-xl font-bold text-white flex-1">{event.name}</h1>
        <StatusBadge status={event.status} />
        <PublishButton event={event} onPublished={(updated) => setEvent(updated)} />
      </div>

      <div className="flex gap-0 border-b border-zinc-800 mb-6">
        {TABS.map((t) => (
          <button
            key={t.key}
            onClick={() => setTab(t.key)}
            className={`px-4 py-2.5 text-sm border-b-2 transition-colors ${
              tab === t.key
                ? 'border-[#CC0000] text-white'
                : 'border-transparent text-zinc-500 hover:text-white'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {tab === 'details' && <DetailsTab event={event} onSaved={setEvent} />}
      {tab === 'tickets' && <TicketsTab eventId={id} tiers={event.ticketTypes} onUpdated={(tiers) => setEvent({ ...event, ticketTypes: tiers })} />}
      {tab === 'orders' && <OrdersTab orders={orders} />}
      {tab === 'analytics' && <AnalyticsTab analytics={analytics} />}
      {tab === 'checkin' && <CheckInTab eventId={id} />}
    </div>
  )
}

function StatusBadge({ status }: { status: string }) {
  return (
    <span className={`px-2 py-0.5 text-xs rounded-full font-medium ${
      status === 'published' ? 'bg-green-900/50 text-green-400 border border-green-800' : 'bg-zinc-800 text-zinc-400 border border-zinc-700'
    }`}>
      {status}
    </span>
  )
}

function PublishButton({ event, onPublished }: { event: Event; onPublished: (e: Event) => void }) {
  const [pending, setPending] = useState(false)
  const isPublished = event.status === 'published'

  async function toggle() {
    setPending(true)
    const action = isPublished ? 'unpublish' : 'publish'
    const res = await fetch(`/api/admin/events/${event.id}/publish`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ action }),
    })
    const body = await res.json().catch(() => ({})) as Event
    if (res.ok) onPublished(body)
    setPending(false)
  }

  return (
    <button
      onClick={toggle}
      disabled={pending}
      className={`px-4 py-2 text-xs uppercase tracking-wider transition-colors disabled:opacity-40 ${
        isPublished
          ? 'border border-zinc-600 text-zinc-400 hover:text-white hover:border-white'
          : 'bg-[#CC0000] text-white hover:bg-red-700'
      }`}
    >
      {pending ? '…' : isPublished ? 'Unpublish' : 'Publish'}
    </button>
  )
}

function ImageUpload({ value, onChange }: { value: string; onChange: (url: string) => void }) {
  const [uploading, setUploading] = useState(false)
  const [uploadError, setUploadError] = useState<string | null>(null)

  async function handleFile(file: File) {
    setUploading(true)
    setUploadError(null)
    const fd = new FormData()
    fd.append('file', file)
    try {
      const res = await fetch('/api/admin/upload', { method: 'POST', body: fd })
      const body = await res.json().catch(() => ({})) as { url?: string; error?: string }
      if (res.ok && body.url) { onChange(body.url) }
      else { setUploadError(body.error ?? 'Upload failed') }
    } catch {
      setUploadError('Upload failed')
    }
    setUploading(false)
  }

  return (
    <div>
      <span className="block text-xs text-zinc-400 mb-1 uppercase tracking-wider">Hero / Flyer Image</span>
      <label className={`block border-2 border-dashed transition-colors cursor-pointer ${uploading ? 'border-zinc-600 opacity-60' : 'border-zinc-700 hover:border-[#CC0000]'}`}>
        <input
          type="file"
          accept="image/jpeg,image/png,image/webp,image/gif"
          className="sr-only"
          disabled={uploading}
          onChange={(e) => { const f = e.target.files?.[0]; if (f) handleFile(f) }}
        />
        {value ? (
          <div className="relative">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={value} alt="" className="w-full h-40 object-cover object-center" />
            <div className="absolute inset-0 bg-black/40 flex items-center justify-center opacity-0 hover:opacity-100 transition-opacity">
              <span className="text-white text-xs uppercase tracking-wider">Replace image</span>
            </div>
          </div>
        ) : (
          <div className="h-32 flex flex-col items-center justify-center gap-2 text-zinc-500">
            <svg className="w-8 h-8" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z" />
            </svg>
            <span className="text-xs">{uploading ? 'Uploading…' : 'Click to upload flyer'}</span>
          </div>
        )}
      </label>
      {uploadError && <p className="text-red-400 text-xs mt-1">{uploadError}</p>}
      {value && (
        <button
          type="button"
          onClick={() => onChange('')}
          className="mt-1 text-xs text-zinc-500 hover:text-red-400 transition-colors"
        >
          Remove image
        </button>
      )}
    </div>
  )
}

function DetailsTab({ event, onSaved }: { event: Event; onSaved: (e: Event) => void }) {
  const [form, setForm] = useState({
    name: event.name,
    description: event.description,
    agePolicy: event.agePolicy,
    dresscode: event.dresscode ?? '',
    heroImageUrl: event.heroImageUrl ?? '',
    admissionCap: event.admissionCap?.toString() ?? '',
  })
  const [pending, setPending] = useState(false)
  const [msg, setMsg] = useState<string | null>(null)

  async function onSubmit(e: FormEvent) {
    e.preventDefault()
    setPending(true)
    setMsg(null)
    const res = await fetch(`/api/admin/events/${event.id}`, {
      method: 'PATCH',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        name: form.name,
        description: form.description,
        agePolicy: form.agePolicy,
        dresscode: form.dresscode || null,
        heroImageUrl: form.heroImageUrl || null,
        admissionCap: form.admissionCap ? Number(form.admissionCap) : null,
      }),
    })
    const body = await res.json().catch(() => ({})) as Event & { error?: string }
    if (res.ok) { onSaved(body); setMsg('Saved') }
    else setMsg(body.error ?? 'Save failed')
    setPending(false)
    setTimeout(() => setMsg(null), 3000)
  }

  return (
    <form onSubmit={onSubmit} className="space-y-4 max-w-xl">
      <Field label="Event name" value={form.name} onChange={(v) => setForm({ ...form, name: v })} required />
      <div>
        <span className="block text-xs text-zinc-400 mb-1 uppercase tracking-wider">Description</span>
        <textarea
          value={form.description}
          onChange={(e) => setForm({ ...form, description: e.target.value })}
          rows={3}
          className="w-full bg-zinc-900 border border-zinc-700 text-white px-3 py-2.5 text-sm focus:outline-none focus:border-[#CC0000] resize-none"
        />
      </div>
      <div className="grid grid-cols-2 gap-4">
        <Field label="Age policy" value={form.agePolicy} onChange={(v) => setForm({ ...form, agePolicy: v })} required />
        <Field label="Dress code" value={form.dresscode} onChange={(v) => setForm({ ...form, dresscode: v })} />
      </div>
      <Field label="Admission cap" value={form.admissionCap} onChange={(v) => setForm({ ...form, admissionCap: v })} type="number" />
      <ImageUpload value={form.heroImageUrl} onChange={(url) => setForm({ ...form, heroImageUrl: url })} />
      {event.venue && (
        <p className="text-xs text-zinc-500">{event.venue.name} · {event.venue.city}, {event.venue.state}</p>
      )}
      <div className="flex items-center gap-4">
        <button type="submit" disabled={pending} className="bg-[#CC0000] text-white px-5 py-2 text-sm uppercase tracking-wider disabled:opacity-40">
          {pending ? 'Saving…' : 'Save'}
        </button>
        {msg && <span className={`text-sm ${msg === 'Saved' ? 'text-green-400' : 'text-red-400'}`}>{msg}</span>}
      </div>
    </form>
  )
}

function TicketsTab({ eventId, tiers, onUpdated }: { eventId: string; tiers: Tier[]; onUpdated: (tiers: Tier[]) => void }) {
  const [showNew, setShowNew] = useState(false)
  const [form, setForm] = useState({ name: '', priceCents: '', inventoryCap: '', admits: '1', minPerOrder: '1', maxPerOrder: '8', visibility: 'public', description: '' })
  const [pending, setPending] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function createTier(e: FormEvent) {
    e.preventDefault()
    setPending(true)
    setError(null)
    const res = await fetch('/api/admin/ticket-types', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        eventId,
        name: form.name,
        priceCents: Math.round(Number(form.priceCents) * 100),
        inventoryCap: Number(form.inventoryCap),
        admits: Number(form.admits),
        minPerOrder: Number(form.minPerOrder),
        maxPerOrder: Number(form.maxPerOrder),
        visibility: form.visibility,
        description: form.description || null,
      }),
    })
    const body = await res.json().catch(() => ({})) as Tier & { error?: string }
    if (!res.ok) { setError(body.error ?? 'Failed'); setPending(false); return }
    onUpdated([...tiers, body])
    setShowNew(false)
    setForm({ name: '', priceCents: '', inventoryCap: '', admits: '1', minPerOrder: '1', maxPerOrder: '8', visibility: 'public', description: '' })
    setPending(false)
  }

  return (
    <div>
      <div className="mb-4 flex justify-end">
        <button onClick={() => setShowNew(!showNew)} className="bg-[#CC0000] text-white px-4 py-2 text-xs uppercase tracking-wider">
          + Add tier
        </button>
      </div>

      {showNew && (
        <form onSubmit={createTier} className="bg-zinc-900 border border-zinc-800 p-4 mb-4 space-y-3">
          <p className="text-sm text-white font-medium mb-2">New ticket tier</p>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Name" value={form.name} onChange={(v) => setForm({ ...form, name: v })} required />
            <Field label="Price ($)" value={form.priceCents} onChange={(v) => setForm({ ...form, priceCents: v })} type="number" required />
          </div>
          <div className="grid grid-cols-3 gap-3">
            <Field label="Capacity" value={form.inventoryCap} onChange={(v) => setForm({ ...form, inventoryCap: v })} type="number" required />
            <Field label="Admits" value={form.admits} onChange={(v) => setForm({ ...form, admits: v })} type="number" required />
            <div>
              <span className="block text-xs text-zinc-400 mb-1 uppercase tracking-wider">Visibility</span>
              <select
                value={form.visibility}
                onChange={(e) => setForm({ ...form, visibility: e.target.value })}
                className="w-full bg-zinc-800 border border-zinc-700 text-white px-3 py-2.5 text-sm focus:outline-none focus:border-[#CC0000]"
              >
                <option value="public">Public</option>
                <option value="hidden">Hidden</option>
                <option value="access_code">Access code</option>
              </select>
            </div>
          </div>
          <Field label="Description (optional)" value={form.description} onChange={(v) => setForm({ ...form, description: v })} />
          {error && <p className="text-red-400 text-xs">{error}</p>}
          <div className="flex gap-2">
            <button type="submit" disabled={pending} className="bg-[#CC0000] text-white px-4 py-2 text-xs uppercase tracking-wider disabled:opacity-40">
              {pending ? 'Creating…' : 'Create'}
            </button>
            <button type="button" onClick={() => setShowNew(false)} className="text-zinc-400 text-sm px-3">Cancel</button>
          </div>
        </form>
      )}

      {tiers.length === 0 ? (
        <p className="text-zinc-500 text-sm">No ticket tiers yet.</p>
      ) : (
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-zinc-800 text-zinc-400 text-xs uppercase tracking-wider">
              <th className="pb-2 pr-6 text-left">Tier</th>
              <th className="pb-2 pr-6 text-left">Visibility</th>
              <th className="pb-2 pr-6 text-right">Price</th>
              <th className="pb-2 pr-6 text-right">Sold</th>
              <th className="pb-2 text-right">Cap</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-zinc-800">
            {tiers.sort((a, b) => a.sortOrder - b.sortOrder).map((tier) => (
              <tr key={tier.id}>
                <td className="py-2.5 pr-6 text-white">{tier.name}</td>
                <td className="py-2.5 pr-6 text-zinc-400 text-xs">{tier.visibility}</td>
                <td className="py-2.5 pr-6 text-right text-zinc-300">{formatCents(tier.priceCents)}</td>
                <td className="py-2.5 pr-6 text-right text-zinc-300">{tier.soldCount}</td>
                <td className="py-2.5 text-right text-zinc-400">{tier.inventoryCap}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  )
}

function OrdersTab({ orders }: { orders: Order[] }) {
  if (orders.length === 0) return <p className="text-zinc-500 text-sm">No orders yet.</p>
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-sm">
        <thead>
          <tr className="border-b border-zinc-800 text-zinc-400 text-xs uppercase tracking-wider">
            <th className="pb-2 pr-6 text-left">Order #</th>
            <th className="pb-2 pr-6 text-left">Name</th>
            <th className="pb-2 pr-6 text-left">Email</th>
            <th className="pb-2 pr-6 text-left">Status</th>
            <th className="pb-2 text-right">Total</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-zinc-800">
          {orders.map((order) => (
            <tr key={order.id}>
              <td className="py-2.5 pr-6 font-mono text-zinc-300 text-xs">{order.publicNumber}</td>
              <td className="py-2.5 pr-6 text-white">{order.name}</td>
              <td className="py-2.5 pr-6 text-zinc-400 text-xs">{order.email}</td>
              <td className="py-2.5 pr-6">
                <span className={`text-xs px-1.5 py-0.5 rounded ${
                  order.status === 'paid' ? 'bg-green-900/40 text-green-400' : 'bg-zinc-800 text-zinc-400'
                }`}>{order.status}</span>
              </td>
              <td className="py-2.5 text-right text-zinc-300">{formatCents(order.totalCents)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

function AnalyticsTab({ analytics }: { analytics: Analytics | null }) {
  if (!analytics) return <p className="text-zinc-500 text-sm">Loading analytics…</p>
  return (
    <div>
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-8">
        {[
          { label: 'Tickets sold', value: String(analytics.ticketsSold) },
          { label: 'Gross revenue', value: formatCents(analytics.grossRevenueCents) },
          { label: 'Net revenue', value: formatCents(analytics.netRevenueCents) },
          { label: 'Check-ins', value: `${analytics.checkIns} / ${analytics.totalAdmissions}` },
        ].map((stat) => (
          <div key={stat.label} className="bg-zinc-900 border border-zinc-800 p-4">
            <p className="text-xs text-zinc-500 uppercase tracking-wider mb-1">{stat.label}</p>
            <p className="text-xl font-bold text-white">{stat.value}</p>
          </div>
        ))}
      </div>
      <table className="w-full text-sm">
        <thead>
          <tr className="border-b border-zinc-800 text-zinc-400 text-xs uppercase tracking-wider">
            <th className="pb-2 pr-6 text-left">Tier</th>
            <th className="pb-2 pr-6 text-right">Sold</th>
            <th className="pb-2 pr-6 text-right">Remaining</th>
            <th className="pb-2 text-right">Check-ins</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-zinc-800">
          {analytics.byTier.map((tier) => (
            <tr key={tier.id}>
              <td className="py-2.5 pr-6 text-white">{tier.name}</td>
              <td className="py-2.5 pr-6 text-right text-zinc-300">{tier.sold}</td>
              <td className="py-2.5 pr-6 text-right text-zinc-400">{tier.remaining}</td>
              <td className="py-2.5 text-right text-zinc-400">{tier.checkedIn}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

function CheckInTab({ eventId }: { eventId: string }) {
  const [input, setInput] = useState('')
  const [result, setResult] = useState<{ ok: boolean; name?: string; tier?: string; reason?: string } | null>(null)
  const [pending, setPending] = useState(false)

  async function scan(e: FormEvent) {
    e.preventDefault()
    if (!input.trim()) return
    setPending(true)
    setResult(null)
    const res = await fetch('/api/admin/checkin', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ token: input.trim() }),
    })
    const body = await res.json().catch(() => ({})) as { ok?: boolean; ticket?: { ownerName?: string; ticketType?: { name?: string } }; reason?: string }
    if (res.ok && body.ok) {
      setResult({ ok: true, name: body.ticket?.ownerName ?? '—', tier: body.ticket?.ticketType?.name ?? '—' })
    } else {
      setResult({ ok: false, reason: body.reason ?? 'Invalid ticket' })
    }
    setInput('')
    setPending(false)
  }

  return (
    <div className="max-w-sm">
      <p className="text-zinc-400 text-sm mb-4">Paste or scan a ticket token to check in.</p>
      <form onSubmit={scan} className="flex gap-2 mb-4">
        <input
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="Ticket token…"
          className="flex-1 bg-zinc-900 border border-zinc-700 text-white px-3 py-2.5 text-sm focus:outline-none focus:border-[#CC0000]"
          autoFocus
        />
        <button type="submit" disabled={pending || !input.trim()} className="bg-[#CC0000] text-white px-4 py-2 text-sm uppercase tracking-wider disabled:opacity-40">
          {pending ? '…' : 'Check in'}
        </button>
      </form>
      {result && (
        <div className={`p-4 border ${result.ok ? 'border-green-700 bg-green-900/20' : 'border-red-700 bg-red-900/20'}`}>
          {result.ok ? (
            <>
              <p className="text-green-400 font-bold text-lg mb-1">✓ Admitted</p>
              <p className="text-white text-sm">{result.name}</p>
              <p className="text-zinc-400 text-xs">{result.tier}</p>
            </>
          ) : (
            <p className="text-red-400">{result.reason}</p>
          )}
        </div>
      )}
    </div>
  )
}

function Field({
  label, value, onChange, type = 'text', required,
}: {
  label: string
  value: string
  onChange: (v: string) => void
  type?: string
  required?: boolean
}) {
  return (
    <label className="block">
      <span className="block text-xs text-zinc-400 mb-1 uppercase tracking-wider">{label}{required && ' *'}</span>
      <input
        type={type}
        required={required}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="w-full bg-zinc-900 border border-zinc-700 text-white px-3 py-2.5 text-sm focus:outline-none focus:border-[#CC0000]"
      />
    </label>
  )
}
