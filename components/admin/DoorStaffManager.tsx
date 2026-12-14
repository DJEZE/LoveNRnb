'use client'

import { useCallback, useEffect, useState, type FormEvent } from 'react'

type Row = { id: string; email: string; isActive: boolean }

export function DoorStaffManager() {
  const [rows, setRows] = useState<Row[]>([])
  const [email, setEmail] = useState('')
  const [error, setError] = useState('')

  const load = useCallback(async () => {
    const res = await fetch('/api/admin/door-staff')
    if (res.ok) setRows((await res.json()).staff)
  }, [])
  useEffect(() => { void load() }, [load])

  async function act(body: object) {
    setError('')
    const res = await fetch('/api/admin/door-staff', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) })
    if (!res.ok) setError((await res.json().catch(() => ({}))).error ?? 'Something went wrong.')
    await load()
  }

  async function add(e: FormEvent) {
    e.preventDefault()
    if (!email.trim()) return
    await act({ action: 'add', email })
    setEmail('')
  }

  return (
    <div className="mt-6">
      <form onSubmit={add} className="flex gap-2">
        <input
          type="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          placeholder="staff@email.com"
          className="min-h-11 min-w-0 flex-1 rounded-lg border border-zinc-700 bg-zinc-900 px-3 text-white"
        />
        <button className="min-h-11 rounded-lg bg-white px-4 font-semibold text-black">Add</button>
      </form>
      {error && <p className="mt-2 text-sm text-red-400">{error}</p>}
      <ul className="mt-4 space-y-2">
        {rows.map((r) => (
          <li key={r.id} className="flex items-center justify-between gap-3 rounded-xl bg-zinc-900 px-4 py-3 text-white">
            <span className="min-w-0 truncate">{r.email}{!r.isActive && <span className="ml-2 text-xs text-zinc-500">removed</span>}</span>
            {r.isActive
              ? <button onClick={() => act({ action: 'remove', id: r.id })} className="min-h-11 text-sm text-red-400">Remove</button>
              : <button onClick={() => act({ action: 'add', email: r.email })} className="min-h-11 text-sm text-zinc-400">Add back</button>}
          </li>
        ))}
        {rows.length === 0 && <li className="text-sm text-zinc-500">No door staff yet.</li>}
      </ul>
    </div>
  )
}
