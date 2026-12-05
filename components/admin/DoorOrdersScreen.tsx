'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import {
  DOOR_MAX_LIMIT,
  DOOR_PAGE_SIZE,
  DOOR_REFRESH_MS,
  type DoorOrderView,
  type DoorSort,
  type DoorTab,
  type DoorTicketState,
} from '@/lib/admin/door-list'
import { formatWallTime } from '@/lib/tickets/zoned-time'
import { GENDER_LABELS } from '@/lib/tickets/buyer'

const TICKET_LABEL: Record<DoorTicketState, string> = {
  scanned: 'Scanned',
  not_scanned: 'Not scanned',
  refunded: 'Refunded',
  void: 'Void',
  transferred: 'Transferred',
}

const SORT_LABEL: Record<DoorSort, string> = {
  newest: 'Newest',
  oldest: 'Oldest',
  name: 'Name A–Z',
}

function nextSort(sort: DoorSort): DoorSort {
  if (sort === 'newest') return 'oldest'
  if (sort === 'oldest') return 'name'
  return 'newest'
}

function scanClock(iso: string | null, timeZone: string): string | null {
  if (!iso) return null
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return null
  return formatWallTime(date, timeZone)
}

function initial(name: string): string {
  const letter = name.trim().charAt(0).toUpperCase()
  return letter || '?'
}

export function DoorOrdersScreen({
  eventId,
  eventName,
  venueName,
  timeZone,
}: {
  eventId: string
  eventName: string
  venueName: string
  timeZone: string
}) {
  const [tab, setTab] = useState<DoorTab>('scanned')
  const [sort, setSort] = useState<DoorSort>('newest')
  const [q, setQ] = useState('')
  const [limit, setLimit] = useState(DOOR_PAGE_SIZE)
  const [orders, setOrders] = useState<DoorOrderView[] | null>(null)
  const [hasMore, setHasMore] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [pending, setPending] = useState(true)
  const [expanded, setExpanded] = useState<string | null>(null)
  const requestId = useRef(0)
  const snapshot = useRef({ tab, sort, q, limit })
  snapshot.current = { tab, sort, q, limit }

  useEffect(() => {
    setLimit(DOOR_PAGE_SIZE)
  }, [tab, sort, q])

  const pull = useCallback(async (
    mode: 'replace' | 'silent',
    frame: { tab: DoorTab; sort: DoorSort; q: string; limit: number },
  ) => {
    const id = ++requestId.current
    if (mode === 'replace') setPending(true)
    const params = new URLSearchParams({
      tab: frame.tab,
      sort: frame.sort,
      limit: String(frame.limit),
      offset: '0',
    })
    const needle = frame.q.trim()
    if (needle) params.set('q', needle)
    try {
      const res = await fetch(`/api/admin/events/${eventId}/door-orders?${params}`, { cache: 'no-store' })
      if (id !== requestId.current) return
      if (res.status === 401) {
        window.location.assign('/admin/login')
        return
      }
      const body = await res.json().catch(() => ({})) as {
        orders?: DoorOrderView[]
        hasMore?: boolean
        error?: string
      }
      if (!res.ok) {
        if (mode === 'replace') setError(body.error ?? 'Could not load orders')
        setPending(false)
        return
      }
      setOrders(body.orders ?? [])
      setHasMore(Boolean(body.hasMore))
      setError(null)
      setPending(false)
    } catch {
      if (id !== requestId.current) return
      if (mode === 'replace') setError('Could not load orders')
      setPending(false)
    }
  }, [eventId])

  useEffect(() => {
    const handle = window.setTimeout(() => {
      void pull('replace', { tab, sort, q, limit })
    }, q.trim() ? 250 : 0)
    return () => window.clearTimeout(handle)
  }, [pull, tab, sort, q, limit])

  useEffect(() => {
    function refresh() {
      if (document.visibilityState === 'hidden') return
      void pull('silent', snapshot.current)
    }
    const timer = window.setInterval(refresh, DOOR_REFRESH_MS)
    window.addEventListener('focus', refresh)
    document.addEventListener('visibilitychange', refresh)
    return () => {
      window.clearInterval(timer)
      window.removeEventListener('focus', refresh)
      document.removeEventListener('visibilitychange', refresh)
    }
  }, [pull])

  const searching = q.trim().length > 0
  const emptyTitle = tab === 'scanned' ? 'No orders scanned' : 'No unscanned orders'
  const emptyBody = tab === 'scanned'
    ? 'All scanned orders will appear here'
    : 'Orders that have not been scanned will appear here'

  return (
    <div className="min-h-full bg-black text-white">
      <header className="sticky top-0 z-20 border-b border-zinc-800 bg-zinc-950 px-4 pb-3 pt-[max(0.75rem,env(safe-area-inset-top))]">
        <div className="flex items-center gap-3">
          <Link
            href={`/admin/scan?event=${eventId}`}
            aria-label="Back"
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-zinc-800"
          >
            <svg className="h-5 w-5" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" />
            </svg>
          </Link>
          <div className="min-w-0 flex-1">
            <h1 className="text-lg font-semibold leading-tight">Orders</h1>
            <p className="truncate text-xs text-zinc-400">{eventName} · {venueName}</p>
          </div>
        </div>

        <div role="tablist" aria-label="Scan status" className="mt-3 grid h-11 grid-cols-2 rounded-full bg-zinc-900 p-1">
          {([
            ['scanned', 'Scanned'],
            ['not_scanned', 'Not scanned'],
          ] as const).map(([value, label]) => {
            const selected = tab === value
            return (
              <button
                key={value}
                type="button"
                role="tab"
                aria-selected={selected}
                onClick={() => {
                  setTab(value)
                  setExpanded(null)
                }}
                className={`rounded-full text-sm font-semibold ${selected ? 'bg-white text-black' : 'text-zinc-300'}`}
              >
                {label}
              </button>
            )
          })}
        </div>

        <div className="mt-3 flex gap-2">
          <input
            value={q}
            onChange={(event) => setQ(event.target.value)}
            placeholder="Search name, email, or order #"
            aria-label="Search name, email, or order #"
            type="search"
            enterKeyHint="search"
            autoCapitalize="none"
            autoCorrect="off"
            autoComplete="off"
            spellCheck={false}
            className="h-11 min-w-0 flex-1 rounded-xl border border-zinc-700 bg-zinc-900 px-3 text-base text-white placeholder:text-zinc-500"
          />
          <button
            type="button"
            onClick={() => setSort((current) => nextSort(current))}
            aria-label={`Sort: ${SORT_LABEL[sort]}. Change sort.`}
            className="h-11 shrink-0 rounded-xl border border-zinc-700 bg-zinc-900 px-3 text-sm font-semibold text-white"
          >
            {SORT_LABEL[sort]}
          </button>
        </div>
      </header>

      {error ? (
        <div className="px-4 py-10 text-center">
          <p className="text-sm text-red-300">{error}</p>
          <button
            type="button"
            onClick={() => void pull('replace', snapshot.current)}
            className="mt-4 h-11 rounded-full bg-white px-5 text-sm font-semibold text-black"
          >
            Try again
          </button>
        </div>
      ) : null}

      {!error && pending && orders === null ? (
        <p className="px-4 py-10 text-center text-sm text-zinc-400">Loading orders…</p>
      ) : null}

      {!error && orders && orders.length === 0 ? (
        <div className="px-6 py-16 text-center">
          <p className="text-lg font-semibold text-white">{searching ? 'No matching orders' : emptyTitle}</p>
          <p className="mt-1 text-sm text-zinc-400">
            {searching ? 'Try a different name, email, or order number.' : emptyBody}
          </p>
        </div>
      ) : null}

      {orders && orders.length > 0 ? (
        <ul className={pending ? 'opacity-70' : undefined}>
          {orders.map((order) => {
            const open = expanded === order.id
            const clock = scanClock(order.latestScanAt, timeZone)
            return (
              <li key={order.id} className="border-b border-zinc-800">
                <button
                  type="button"
                  aria-expanded={open}
                  onClick={() => setExpanded(open ? null : order.id)}
                  className="flex w-full min-h-[4.5rem] items-start gap-3 px-4 py-3 text-left"
                >
                  <span className="mt-0.5 flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-zinc-800 text-sm font-semibold">
                    {initial(order.name)}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="flex items-baseline justify-between gap-3">
                      <span className="min-w-0 truncate text-base font-semibold text-white">{order.name}</span>
                      {tab === 'scanned' ? (
                        <span className="shrink-0 text-sm font-semibold tabular-nums text-white">
                          {order.scannedCount}/{order.ticketCount}
                        </span>
                      ) : null}
                    </span>
                    <span className="mt-0.5 flex items-baseline justify-between gap-3">
                      <span className="min-w-0 truncate text-sm text-zinc-400">{order.email}</span>
                      {tab === 'scanned' && clock ? (
                        <span className="shrink-0 text-xs text-zinc-400">{clock}</span>
                      ) : null}
                    </span>
                    <span className="mt-0.5 block truncate text-xs text-zinc-500">
                      {[order.phone, order.gender ? GENDER_LABELS[order.gender] : ''].filter(Boolean).join(' · ') || '—'}
                    </span>
                    <span className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-zinc-300">
                      <span className="font-mono text-zinc-400">{order.publicNumber}</span>
                      <span>{order.ticketCount} {order.ticketCount === 1 ? 'ticket' : 'tickets'} · {order.typeLabel}</span>
                      {order.comp ? (
                        <span className="rounded-full bg-amber-950 px-2 py-0.5 font-semibold text-amber-200">Comp</span>
                      ) : null}
                    </span>
                  </span>
                </button>
                {open ? (
                  <ul className="space-y-2 px-4 pb-4">
                    {order.tickets.map((ticket) => {
                      const ticketClock = scanClock(ticket.checkedInAt, timeZone)
                      return (
                        <li key={ticket.id} className="flex min-h-11 items-center justify-between gap-3 rounded-xl bg-zinc-900 px-3 py-2">
                          <span className="min-w-0">
                            <span className="flex flex-wrap items-center gap-2 text-sm font-medium text-white">
                              {ticket.typeName}
                              {ticket.comp ? (
                                <span className="rounded-full bg-amber-950 px-2 py-0.5 text-[11px] font-semibold text-amber-200">Comp</span>
                              ) : null}
                            </span>
                            <span className="block truncate text-xs text-zinc-400">{ticket.ownerName}{ticket.ownerPhone ? ` · ${ticket.ownerPhone}` : ''}</span>
                          </span>
                          <span className="shrink-0 text-right">
                            <span className={`block text-xs font-semibold ${ticket.state === 'scanned' ? 'text-green-300' : 'text-zinc-300'}`}>
                              {TICKET_LABEL[ticket.state]}
                            </span>
                            {ticket.state === 'scanned' && ticketClock ? (
                              <span className="block text-[11px] text-zinc-400">{ticketClock}</span>
                            ) : null}
                          </span>
                        </li>
                      )
                    })}
                  </ul>
                ) : null}
              </li>
            )
          })}
        </ul>
      ) : null}

      {orders && orders.length > 0 && hasMore ? (
        <div className="px-4 py-4">
          {limit >= DOOR_MAX_LIMIT ? (
            <p className="text-center text-sm text-zinc-400">Showing the first {DOOR_MAX_LIMIT}. Search to narrow the list.</p>
          ) : (
            <button
              type="button"
              onClick={() => setLimit((current) => Math.min(current + DOOR_PAGE_SIZE, DOOR_MAX_LIMIT))}
              className="h-12 w-full rounded-full bg-zinc-800 text-sm font-semibold text-white"
            >
              Load more
            </button>
          )}
        </div>
      ) : null}
    </div>
  )
}
