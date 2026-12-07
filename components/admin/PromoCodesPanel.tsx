'use client'

import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { formatCents } from '@/lib/tickets/money'
import { promoStatus, type PromoDiscountType, type PromoStatus } from '@/lib/tickets/promo'
import { utcToZonedInput, zonedLocalToUtc } from '@/lib/tickets/zoned-time'

type PromoRow = {
  id: string
  code: string
  discountType: PromoDiscountType
  discountValue: number
  maxUses: number | null
  usedCount: number
  isActive: boolean
  startsAt: string | null
  expiresAt: string | null
}

type FormState = {
  code: string
  discountType: PromoDiscountType
  value: string
  maxUses: string
  starts: string
  ends: string
}

const EMPTY_FORM: FormState = {
  code: '',
  discountType: 'percent',
  value: '',
  maxUses: '',
  starts: '',
  ends: '',
}

const STATUS_LABEL: Record<PromoStatus, string> = {
  active: 'Active',
  scheduled: 'Scheduled',
  expired: 'Expired',
  off: 'Off',
  used_up: 'Used up',
}

const inputClass = 'min-h-11 w-full border border-zinc-700 bg-zinc-900 px-3 text-sm text-white focus:border-[#CC0000] focus:outline-none'
const labelClass = 'mb-1 block text-xs uppercase tracking-wider text-zinc-400'

export function PromoCodesPanel({ eventId, timeZone }: { eventId: string; timeZone: string }) {
  const [codes, setCodes] = useState<PromoRow[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [showForm, setShowForm] = useState(false)
  const [editingId, setEditingId] = useState<string | null>(null)
  const [form, setForm] = useState<FormState>(EMPTY_FORM)
  const [pending, setPending] = useState(false)

  const load = useCallback(async () => {
    const res = await fetch(`/api/admin/promo-codes?eventId=${encodeURIComponent(eventId)}`)
    const data = await res.json().catch(() => null) as { error?: string } | PromoRow[] | null
    if (!res.ok || !Array.isArray(data)) {
      setError(data && !Array.isArray(data) ? data.error ?? 'Could not load promo codes.' : 'Could not load promo codes.')
      setCodes([])
      setLoading(false)
      return
    }
    setError(null)
    setCodes(data)
    setLoading(false)
  }, [eventId])

  useEffect(() => {
    void load()
  }, [load])

  function openCreate() {
    setEditingId(null)
    setForm(EMPTY_FORM)
    setError(null)
    setShowForm(true)
  }

  function openEdit(row: PromoRow) {
    setEditingId(row.id)
    setForm({
      code: row.code,
      discountType: row.discountType === 'fixed' ? 'fixed' : 'percent',
      value: row.discountType === 'fixed' ? dollarsFromCents(row.discountValue) : String(row.discountValue),
      maxUses: row.maxUses === null ? '' : String(row.maxUses),
      starts: row.startsAt ? utcToZonedInput(new Date(row.startsAt), timeZone) : '',
      ends: row.expiresAt ? utcToZonedInput(new Date(row.expiresAt), timeZone) : '',
    })
    setError(null)
    setShowForm(true)
  }

  async function onSubmit(event: FormEvent) {
    event.preventDefault()
    const discountValue = form.discountType === 'percent'
      ? Number(form.value)
      : Math.round(Number(form.value) * 100)
    if (!Number.isInteger(discountValue)) {
      setError(form.discountType === 'percent' ? 'Percent must be a whole number.' : 'Enter a dollar amount.')
      return
    }
    const startsAt = form.starts ? zonedLocalToUtc(form.starts, timeZone) : null
    const expiresAt = form.ends ? zonedLocalToUtc(form.ends, timeZone) : null
    if (form.starts && !startsAt) {
      setError('Start is not a valid date.')
      return
    }
    if (form.ends && !expiresAt) {
      setError('End is not a valid date.')
      return
    }
    const maxUses = form.maxUses.trim() === '' ? null : Number(form.maxUses)
    const payload = {
      code: form.code,
      discountType: form.discountType,
      discountValue,
      maxUses,
      startsAt: startsAt ? startsAt.toISOString() : null,
      expiresAt: expiresAt ? expiresAt.toISOString() : null,
    }
    setPending(true)
    setError(null)
    const res = await fetch('/api/admin/promo-codes', {
      method: editingId ? 'PATCH' : 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(editingId ? { id: editingId, ...payload } : { eventId, ...payload }),
    })
    const body = await res.json().catch(() => ({})) as { error?: string }
    setPending(false)
    if (!res.ok) {
      setError(body.error ?? 'Could not save that promo code.')
      return
    }
    setShowForm(false)
    setEditingId(null)
    setForm(EMPTY_FORM)
    await load()
  }

  async function setActive(row: PromoRow, isActive: boolean) {
    setError(null)
    const res = await fetch('/api/admin/promo-codes', {
      method: 'PATCH',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ id: row.id, isActive }),
    })
    const body = await res.json().catch(() => ({})) as { error?: string }
    if (!res.ok) {
      setError(body.error ?? 'Could not update that promo code.')
      return
    }
    await load()
  }

  async function remove(row: PromoRow) {
    if (!window.confirm(`Delete ${row.code}?`)) return
    setError(null)
    const res = await fetch(`/api/admin/promo-codes?id=${encodeURIComponent(row.id)}`, { method: 'DELETE' })
    const body = await res.json().catch(() => ({})) as { error?: string }
    if (!res.ok) {
      setError(body.error ?? 'Could not delete that promo code.')
      return
    }
    await load()
  }

  return (
    <div>
      <div className="mb-4 flex items-center justify-between gap-3">
        <h2 className="text-sm font-semibold text-white">Promo codes</h2>
        <button type="button" onClick={openCreate} className="min-h-11 bg-[#CC0000] px-4 py-2 text-xs uppercase tracking-wider text-white">
          + Add code
        </button>
      </div>

      {showForm && (
        <form onSubmit={onSubmit} className="mb-4 space-y-3 border border-zinc-800 bg-zinc-900 p-4">
          <p className="text-sm font-medium text-white">{editingId ? 'Edit promo code' : 'New promo code'}</p>
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="block">
              <span className={labelClass}>Code *</span>
              <input
                aria-label="Promo code"
                required
                value={form.code}
                onChange={(event) => setForm({ ...form, code: event.target.value.toUpperCase() })}
                className={inputClass}
                autoComplete="off"
              />
            </label>
            <label className="block">
              <span className={labelClass}>Discount type *</span>
              <select
                aria-label="Discount type"
                value={form.discountType}
                onChange={(event) => setForm({ ...form, discountType: event.target.value as PromoDiscountType })}
                className={inputClass}
              >
                <option value="percent">Percent</option>
                <option value="fixed">Fixed amount</option>
              </select>
            </label>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="block">
              <span className={labelClass}>{form.discountType === 'percent' ? 'Value *' : 'Value ($) *'}</span>
              <input
                aria-label={form.discountType === 'percent' ? 'Percent off' : 'Dollar amount off'}
                required
                type="number"
                min={form.discountType === 'percent' ? 1 : 0.01}
                max={form.discountType === 'percent' ? 100 : undefined}
                step={form.discountType === 'percent' ? 1 : 0.01}
                value={form.value}
                onChange={(event) => setForm({ ...form, value: event.target.value })}
                className={inputClass}
              />
            </label>
            <label className="block">
              <span className={labelClass}>Max uses</span>
              <input
                aria-label="Max uses"
                type="number"
                min={1}
                step={1}
                value={form.maxUses}
                onChange={(event) => setForm({ ...form, maxUses: event.target.value })}
                placeholder="No limit"
                className={inputClass}
              />
            </label>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="block">
              <span className={labelClass}>Starts</span>
              <input
                aria-label="Starts"
                type="datetime-local"
                value={form.starts}
                onChange={(event) => setForm({ ...form, starts: event.target.value })}
                className={inputClass}
              />
            </label>
            <label className="block">
              <span className={labelClass}>Ends</span>
              <input
                aria-label="Ends"
                type="datetime-local"
                value={form.ends}
                onChange={(event) => setForm({ ...form, ends: event.target.value })}
                className={inputClass}
              />
            </label>
          </div>
          {error && <p className="text-xs text-red-400">{error}</p>}
          <div className="flex gap-2">
            <button type="submit" disabled={pending} className="min-h-11 bg-[#CC0000] px-4 py-2 text-xs uppercase tracking-wider text-white disabled:opacity-40">
              {pending ? 'Saving…' : editingId ? 'Save' : 'Create'}
            </button>
            <button
              type="button"
              onClick={() => { setShowForm(false); setEditingId(null); setError(null) }}
              className="px-3 text-sm text-zinc-400"
            >
              Cancel
            </button>
          </div>
        </form>
      )}

      {error && !showForm && <p className="mb-3 text-xs text-red-400">{error}</p>}

      {loading ? (
        <p className="text-sm text-zinc-500">Loading…</p>
      ) : codes.length === 0 ? (
        <p className="text-sm text-zinc-500">No promo codes yet.</p>
      ) : (
        <>
        <ul className="divide-y divide-zinc-800 border-t border-zinc-800 md:hidden">
          {codes.map((row) => {
            const status = statusOf(row)
            return (
              <li key={row.id} className="py-3">
                <div className="flex items-baseline justify-between gap-3">
                  <span className="font-mono text-white">{row.code}</span>
                  <span className="text-zinc-300">{discountLabel(row)}</span>
                </div>
                <p className="mt-1 text-xs text-zinc-400">
                  {row.usedCount} / {row.maxUses ?? 'No limit'}. {endsLabel(row, timeZone)}. {STATUS_LABEL[status]}
                </p>
                <div className="mt-2">
                  <RowActions row={row} onEdit={openEdit} onActive={setActive} onDelete={remove} />
                </div>
              </li>
            )
          })}
        </ul>
        <div className="hidden overflow-x-auto md:block">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-zinc-800 text-xs uppercase tracking-wider text-zinc-400">
                <th className="pb-2 pr-4 text-left">Code</th>
                <th className="pb-2 pr-4 text-left">Discount</th>
                <th className="pb-2 pr-4 text-left">Uses</th>
                <th className="pb-2 pr-4 text-left">Ends</th>
                <th className="pb-2 pr-4 text-left">Status</th>
                <th className="pb-2 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-800">
              {codes.map((row) => {
                const status = statusOf(row)
                return (
                  <tr key={row.id}>
                    <td className="py-2.5 pr-4 font-mono text-white">{row.code}</td>
                    <td className="py-2.5 pr-4 text-zinc-300">{discountLabel(row)}</td>
                    <td className="py-2.5 pr-4 text-zinc-300">{row.usedCount} / {row.maxUses ?? 'No limit'}</td>
                    <td className="py-2.5 pr-4 text-zinc-400">{endsLabel(row, timeZone)}</td>
                    <td className="py-2.5 pr-4 text-zinc-300">{STATUS_LABEL[status]}</td>
                    <td className="py-2.5 text-right">
                      <RowActions row={row} onEdit={openEdit} onActive={setActive} onDelete={remove} align="end" />
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
        </>
      )}
    </div>
  )
}

function statusOf(row: PromoRow) {
  return promoStatus({
    isActive: row.isActive,
    startsAt: row.startsAt ? new Date(row.startsAt) : null,
    expiresAt: row.expiresAt ? new Date(row.expiresAt) : null,
    maxUses: row.maxUses,
    usedCount: row.usedCount,
  }, new Date())
}

function RowActions({
  row,
  onEdit,
  onActive,
  onDelete,
  align = 'start',
}: {
  row: PromoRow
  onEdit: (row: PromoRow) => void
  onActive: (row: PromoRow, isActive: boolean) => Promise<void>
  onDelete: (row: PromoRow) => Promise<void>
  align?: 'start' | 'end'
}) {
  return (
    <div className={`flex flex-wrap gap-2 ${align === 'end' ? 'justify-end' : ''}`}>
      <button type="button" onClick={() => onEdit(row)} className="min-h-11 border border-zinc-700 px-3 text-sm text-zinc-300">
        Edit
      </button>
      <button type="button" onClick={() => void onActive(row, !row.isActive)} className="min-h-11 border border-zinc-700 px-3 text-sm text-zinc-300">
        {row.isActive ? 'Turn off' : 'Turn on'}
      </button>
      {row.usedCount === 0 && (
        <button type="button" onClick={() => void onDelete(row)} className="min-h-11 border border-zinc-700 px-3 text-sm text-red-300">
          Delete
        </button>
      )}
    </div>
  )
}

function discountLabel(row: PromoRow) {
  if (row.discountType === 'percent') return `${row.discountValue}%`
  return formatCents(row.discountValue)
}

function dollarsFromCents(cents: number) {
  const dollars = cents / 100
  return Number.isInteger(dollars) ? String(dollars) : dollars.toFixed(2)
}

function endsLabel(row: PromoRow, timeZone: string) {
  const parts: string[] = []
  if (row.startsAt && new Date(row.startsAt) > new Date()) {
    parts.push(`Starts ${formatStamp(row.startsAt, timeZone)}`)
  }
  const end = row.expiresAt ? formatStamp(row.expiresAt, timeZone) : 'No end'
  return parts.length > 0 ? `${parts.join('. ')}. ${end}` : end
}

function formatStamp(iso: string, timeZone: string) {
  return new Intl.DateTimeFormat('en-US', {
    timeZone,
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  }).format(new Date(iso))
}
