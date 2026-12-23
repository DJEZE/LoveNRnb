'use client'

import { useEffect, useState } from 'react'
import type { LivePayload } from '@/lib/partners/live'

function usd(cents: number) {
  return `$${(cents / 100).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
}

function Tile({ label, value, hint }: { label: string; value: string | number; hint?: string }) {
  return (
    <div className="rounded-2xl border border-zinc-800 bg-zinc-900 px-4 py-4">
      <p className="font-body text-[11px] uppercase tracking-[0.15em] text-zinc-500">{label}</p>
      <p className="mt-1 font-display text-3xl font-black tabular-nums">{value}</p>
      {hint ? <p className="mt-1 font-body text-xs text-zinc-500">{hint}</p> : null}
    </div>
  )
}

export function LiveMonitor({ eventId, initial }: { eventId: string; initial: LivePayload }) {
  const [data, setData] = useState(initial)
  const [stale, setStale] = useState(false)

  useEffect(() => {
    let cancelled = false
    const tick = async () => {
      try {
        const res = await fetch(`/api/partner/events/${encodeURIComponent(eventId)}/live`, { cache: 'no-store' })
        if (!res.ok) throw new Error(String(res.status))
        const next = (await res.json()) as LivePayload
        if (!cancelled) {
          setData(next)
          setStale(false)
        }
      } catch {
        if (!cancelled) setStale(true)
      }
    }
    const timer = window.setInterval(tick, 15_000)
    return () => {
      cancelled = true
      window.clearInterval(timer)
    }
  }, [eventId])

  const max = Math.max(0, ...data.checkinsOverTime.map((c) => c.count))
  return (
    <div>
      <p className="mb-4 font-body text-xs text-zinc-500">
        <span className={`mr-2 inline-block h-2 w-2 rounded-full ${stale ? 'bg-amber-400' : 'animate-pulse bg-emerald-400'}`} />
        {stale ? 'Reconnecting…' : 'Live'} · updates every 15 seconds · last update {new Date(data.at).toLocaleTimeString()}
      </p>
      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 lg:grid-cols-4">
        <Tile label="Tickets sold" value={data.ticketsSold.toLocaleString()} />
        <Tile label="Ticket revenue" value={usd(data.netCents)} hint="Net of refunds" />
        <Tile label="Total scanned" value={data.scanned.toLocaleString()} />
        <Tile label="Cumulative admissions" value={data.admitted.toLocaleString()} hint={data.capacity ? `Capacity ${data.capacity}` : undefined} />
        <Tile label="Paid scanned" value={data.paidScanned.toLocaleString()} />
        <Tile label="Free RSVPs scanned" value={data.freeScanned.toLocaleString()} />
        <Tile label="Comps scanned" value={data.compScanned.toLocaleString()} />
        <Tile label="Not scanned yet" value={data.unscanned.toLocaleString()} />
      </div>
      <p className="mt-3 rounded-xl border border-zinc-800 bg-zinc-900/60 px-4 py-3 font-body text-xs text-zinc-400">
        Cumulative admissions counts everyone let in tonight. It is not how many people are inside right now: exits are not tracked.
      </p>
      <section className="mt-6 rounded-2xl border border-zinc-800 bg-zinc-900/60 p-5">
        <h3 className="mb-4 font-body text-xs font-semibold uppercase tracking-[0.15em] text-zinc-400">Check-ins every 15 minutes</h3>
        {max === 0 ? (
          <p className="font-body text-sm text-zinc-500">No check-ins yet</p>
        ) : (
          <div className="flex h-40 items-end gap-1">
            {data.checkinsOverTime.map((c) => (
              <div key={c.label} className="flex h-full flex-1 flex-col items-center justify-end gap-1">
                <div className="w-full rounded-t bg-[#CC0000]" style={{ height: `${(c.count / max) * 100}%` }} title={`${c.label}: ${c.count}`} />
                <span className="font-body text-[9px] text-zinc-500">{c.label}</span>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  )
}
