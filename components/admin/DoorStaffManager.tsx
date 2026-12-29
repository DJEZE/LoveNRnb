'use client'

import { useCallback, useEffect, useState, type FormEvent } from 'react'

type EventInfo = { id: string; name: string; startsAt: string; venue: { city: string; timezone: string } | null }
type Row = { id: string; email: string; isActive: boolean; eventId: string | null; event: EventInfo | null }

function eventLabel(e: EventInfo) {
  const date = new Date(e.startsAt).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric', timeZone: e.venue?.timezone || 'America/Chicago' })
  return `${e.name} · ${date}${e.venue?.city ? ` · ${e.venue.city}` : ''}`
}

/** With `forEventId` this is the Door staff tab inside an event: everyone added works that event, and only its crew is listed. */
export function DoorStaffManager({ forEventId }: { forEventId?: string }) {
  const [rows, setRows] = useState<Row[]>([])
  const [events, setEvents] = useState<EventInfo[]>([])
  const [email, setEmail] = useState('')
  const [eventId, setEventId] = useState(forEventId ?? '')
  const [error, setError] = useState('')

  const load = useCallback(async () => {
    const res = await fetch('/api/admin/door-staff')
    if (!res.ok) return
    const data = await res.json()
    setRows(data.staff)
    setEvents(data.events)
    if (!forEventId) setEventId((cur) => (data.events as EventInfo[]).some((e) => e.id === cur) ? cur : '')
  }, [forEventId])
  useEffect(() => { void load() }, [load])

  async function act(body: object) {
    setError('')
    const res = await fetch('/api/admin/door-staff', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) })
    if (!res.ok) setError((await res.json().catch(() => ({}))).error ?? 'Something went wrong.')
    await load()
    return res.ok
  }

  async function add(e: FormEvent) {
    e.preventDefault()
    if (!email.trim()) return
    if (!eventId) { setError('Choose the event this person is working.'); return }
    // One person works one event, so adding them here takes them off the other one.
    const busy = forEventId ? rows.find((r) => r.isActive && r.email === email.trim().toLowerCase() && r.event && r.eventId !== forEventId) : undefined
    if (busy?.event && !window.confirm(`${busy.email} is on ${eventLabel(busy.event)}. Move them to this event?`)) return
    // Keep the event picked, so a whole crew can be added to it.
    if (await act({ action: 'add', email, eventId })) setEmail('')
  }

  /** Puts the person in the form above, so an event is always chosen before saving. */
  function pickEventFor(r: Row) {
    setError('')
    setEmail(r.email)
    setEventId(events.some((e) => e.id === r.eventId) ? r.eventId ?? '' : '')
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  const shown = forEventId ? rows.filter((r) => r.isActive && r.eventId === forEventId) : rows

  return (
    <div className="mt-6">
      <form onSubmit={add} className="flex flex-wrap gap-2">
        <input
          type="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          placeholder="staff@email.com"
          className="min-h-11 min-w-0 flex-1 rounded-lg border border-zinc-700 bg-zinc-900 px-3 text-white"
        />
        {!forEventId && <select
          value={eventId}
          onChange={(e) => setEventId(e.target.value)}
          aria-label="Event"
          className="order-last min-h-11 w-full rounded-lg border border-zinc-700 bg-zinc-900 px-3 text-white"
        >
          <option value="">Choose one event…</option>
          {events.map((e) => <option key={e.id} value={e.id}>{eventLabel(e)}</option>)}
        </select>}
        <button className="min-h-11 rounded-lg bg-white px-4 font-semibold text-black">{rows.some((r) => r.isActive && !forEventId && r.email === email.trim().toLowerCase()) ? 'Save' : 'Add'}</button>
      </form>
      {error && <p className="mt-2 text-sm text-red-400">{error}</p>}
      <ul className="mt-4 space-y-2">
        {shown.map((r) => (
          <li key={r.id} className="flex items-center justify-between gap-3 rounded-xl bg-zinc-900 px-4 py-3 text-white">
            <span className="min-w-0">
              <span className="block truncate">{r.email}{!r.isActive && <span className="ml-2 text-xs text-zinc-500">removed</span>}</span>
              {r.isActive && !forEventId && (r.event
                ? <span className="block text-sm text-zinc-400">{eventLabel(r.event)}</span>
                : <span className="block text-sm text-amber-400">No event assigned. This person can&apos;t open any event.</span>)}
            </span>
            {r.isActive
              ? (
                <span className="flex shrink-0 gap-4">
                  {!forEventId && <button onClick={() => pickEventFor(r)} className="min-h-11 text-sm text-zinc-400">{r.event ? 'Change event' : 'Choose event'}</button>}
                  <button onClick={() => act({ action: 'remove', id: r.id })} className="min-h-11 text-sm text-red-400">Remove</button>
                </span>
              )
              : <button onClick={() => pickEventFor(r)} className="min-h-11 shrink-0 text-sm text-zinc-400">Add back</button>}
          </li>
        ))}
        {shown.length === 0 && <li className="text-sm text-zinc-500">{forEventId ? 'No door staff on this event yet.' : 'No door staff yet.'}</li>}
      </ul>
    </div>
  )
}
