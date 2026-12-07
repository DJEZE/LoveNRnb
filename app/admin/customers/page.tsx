'use client'

import { useEffect, useState } from 'react'
import { formatCents } from '@/lib/tickets/money'
import { GENDER_LABELS, type BuyerGender } from '@/lib/tickets/buyer'

type CustomerRow = {
  email: string
  firstName: string
  lastName: string
  phone: string
  gender: BuyerGender | null
  birthday: string | null
  instagram: string | null
  tiktok: string | null
  totalSpendCents: number
  orderCount: number
  lastOrderAt: string
}

type EventOption = { id: string; name: string }

export default function CustomersPage() {
  const [q, setQ] = useState('')
  const [eventId, setEventId] = useState('')
  const [sort, setSort] = useState<'spend_desc' | 'spend_asc'>('spend_desc')
  const [customers, setCustomers] = useState<CustomerRow[]>([])
  const [events, setEvents] = useState<EventOption[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    const params = new URLSearchParams()
    if (q.trim()) params.set('q', q.trim())
    if (eventId) params.set('eventId', eventId)
    params.set('sort', sort)
    const handle = window.setTimeout(() => {
      setLoading(true)
      fetch(`/api/admin/customers?${params.toString()}`)
        .then(async (res) => {
          const body = await res.json().catch(() => ({})) as { customers?: CustomerRow[]; events?: EventOption[]; error?: string }
          if (!res.ok) throw new Error(body.error ?? 'Could not load customers')
          setCustomers(body.customers ?? [])
          setEvents(body.events ?? [])
          setError(null)
        })
        .catch((err: unknown) => {
          setError(err instanceof Error ? err.message : 'Could not load customers')
        })
        .finally(() => setLoading(false))
    }, 200)
    return () => window.clearTimeout(handle)
  }, [q, eventId, sort])

  const exportParams = new URLSearchParams()
  if (q.trim()) exportParams.set('q', q.trim())
  if (eventId) exportParams.set('eventId', eventId)
  exportParams.set('sort', sort)

  return (
    <div className="p-4 md:p-8">
      <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-white">Customers</h1>
          <p className="mt-1 text-sm text-zinc-400">One row per email, from paid orders that were not fully refunded.</p>
        </div>
        <a
          href={`/api/admin/customers/export?${exportParams.toString()}`}
          className="inline-flex h-11 items-center bg-white px-4 text-sm font-semibold text-black"
        >
          Export CSV
        </a>
      </div>

      <div className="mb-4 flex flex-wrap gap-2">
        <input
          value={q}
          onChange={(event) => setQ(event.target.value)}
          placeholder="Search name, email, or phone"
          aria-label="Search customers"
          className="h-11 min-w-[16rem] flex-1 border border-zinc-700 bg-zinc-900 px-3 text-sm text-white placeholder:text-zinc-500"
        />
        <select
          value={eventId}
          onChange={(event) => setEventId(event.target.value)}
          aria-label="Filter by event"
          className="h-11 border border-zinc-700 bg-zinc-900 px-3 text-sm text-white"
        >
          <option value="">All events</option>
          {events.map((event) => (
            <option key={event.id} value={event.id}>{event.name}</option>
          ))}
        </select>
      </div>

      {error ? <p className="mb-4 text-sm text-red-400">{error}</p> : null}

      <div className="overflow-x-auto border border-zinc-800">
        <table className="w-full min-w-[860px] text-left text-sm">
          <thead className="bg-zinc-900 text-xs uppercase tracking-wider text-zinc-400">
            <tr>
              <th className="px-3 py-3 font-medium">First name</th>
              <th className="px-3 py-3 font-medium">Last name</th>
              <th className="px-3 py-3 font-medium">Phone</th>
              <th className="px-3 py-3 font-medium">Email</th>
              <th className="px-3 py-3 font-medium">Gender</th>
              <th className="px-3 py-3 font-medium">Birthday</th>
              <th className="px-3 py-3 font-medium">Instagram</th>
              <th className="px-3 py-3 font-medium">TikTok</th>
              <th className="px-3 py-3 font-medium">
                <button type="button" onClick={() => setSort((current) => current === 'spend_desc' ? 'spend_asc' : 'spend_desc')} className="uppercase tracking-wider">
                  Total spend {sort === 'spend_desc' ? '↓' : '↑'}
                </button>
              </th>
              <th className="px-3 py-3 font-medium">Orders</th>
              <th className="px-3 py-3 font-medium">Last order</th>
            </tr>
          </thead>
          <tbody>
            {customers.map((customer) => (
              <tr key={customer.email} className="border-t border-zinc-800">
                <td className="px-3 py-3 text-white">{customer.firstName || '—'}</td>
                <td className="px-3 py-3 text-white">{customer.lastName || '—'}</td>
                <td className="px-3 py-3 text-zinc-300">{customer.phone || '—'}</td>
                <td className="px-3 py-3 text-zinc-300">{customer.email}</td>
                <td className="px-3 py-3 text-zinc-300">{customer.gender ? GENDER_LABELS[customer.gender] : '—'}</td>
                <td className="px-3 py-3 text-zinc-300">{customer.birthday ? new Date(customer.birthday).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }) : '—'}</td>
                <td className="px-3 py-3 text-zinc-300">{customer.instagram ? `@${customer.instagram}` : '—'}</td>
                <td className="px-3 py-3 text-zinc-300">{customer.tiktok ? `@${customer.tiktok}` : '—'}</td>
                <td className="px-3 py-3 text-white tabular-nums">{formatCents(customer.totalSpendCents)}</td>
                <td className="px-3 py-3 text-white tabular-nums">{customer.orderCount}</td>
                <td className="px-3 py-3 text-zinc-300">{new Date(customer.lastOrderAt).toLocaleDateString()}</td>
              </tr>
            ))}
            {!loading && customers.length === 0 ? (
              <tr>
                <td colSpan={11} className="px-3 py-8 text-center text-zinc-500">No customers yet.</td>
              </tr>
            ) : null}
          </tbody>
        </table>
      </div>
    </div>
  )
}
