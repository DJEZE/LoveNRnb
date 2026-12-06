'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { useUser } from '@clerk/nextjs'
import { formatChicagoDate } from '@/lib/tickets/zoned-time'

type Ticket = {
  id: string
  orderPublicNumber: string
  eventName: string
  eventDate: string | null
  ticketTypeName: string
  admits: number
  signedToken: string | null
  status?: string
}

type GroupedEvent = {
  eventName: string
  eventDate: string | null
  tickets: Ticket[]
}

function groupByEvent(tickets: Ticket[]): GroupedEvent[] {
  const map = new Map<string, GroupedEvent>()
  for (const t of tickets) {
    const key = `${t.eventName}__${t.eventDate}`
    if (!map.has(key)) map.set(key, { eventName: t.eventName, eventDate: t.eventDate, tickets: [] })
    map.get(key)!.tickets.push(t)
  }
  return Array.from(map.values())
}

function TicketCard({ ticket }: { ticket: Ticket }) {
  const [showQr, setShowQr] = useState(false)

  return (
    <div className="bg-zinc-900 border border-zinc-800 rounded-2xl overflow-hidden">
      <div className="px-5 py-4 flex items-center justify-between">
        <div>
          <p className="font-body text-xs uppercase tracking-[0.15em] text-zinc-500 mb-0.5">{ticket.ticketTypeName}</p>
          <p className="font-body text-sm text-white font-medium">
            Order <span className="font-mono text-zinc-300">{ticket.orderPublicNumber}</span>
          </p>
          {ticket.admits > 1 && (
            <p className="font-body text-xs text-zinc-500 mt-0.5">Admits {ticket.admits}</p>
          )}
        </div>
        <div className="flex items-center gap-2">
          {ticket.signedToken && (
            <button
              type="button"
              onClick={() => setShowQr(!showQr)}
              className={`h-9 px-3 font-body text-xs uppercase tracking-[0.12em] border transition-colors ${
                showQr
                  ? 'bg-white text-black border-white'
                  : 'text-white/70 border-white/20 hover:text-white hover:border-white/50'
              }`}
            >
              {showQr ? 'Hide QR' : 'QR Code'}
            </button>
          )}
          {ticket.signedToken && (
            <Link
              href={`/pass/${ticket.signedToken}`}
              className="h-9 px-3 font-body text-xs uppercase tracking-[0.12em] bg-[#CC0000] text-white hover:bg-red-700 transition-colors flex items-center"
            >
              Pass →
            </Link>
          )}
        </div>
      </div>

      {showQr && ticket.signedToken && (
        <div className="border-t border-zinc-800 bg-white p-6 flex justify-center">
          <QrCode token={ticket.signedToken} size={200} />
        </div>
      )}
    </div>
  )
}

function QrCode({ token, size }: { token: string; size: number }) {
  const [svg, setSvg] = useState<string | null>(null)

  useEffect(() => {
    import('qrcode').then((QRCode) =>
      QRCode.toString(token, { type: 'svg', margin: 1, errorCorrectionLevel: 'M' })
        .then(setSvg)
        .catch(() => setSvg(null))
    )
  }, [token])

  if (!svg) return <div style={{ width: size, height: size }} className="bg-zinc-100 animate-pulse" />
  return <div style={{ width: size, height: size }} dangerouslySetInnerHTML={{ __html: svg }} />
}

export default function TicketsPage() {
  const { isLoaded, isSignedIn } = useUser()
  const [groups, setGroups] = useState<GroupedEvent[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (!isLoaded || !isSignedIn) return
    fetch('/api/customer/tickets')
      .then((r) => r.json())
      .then((data) => {
        setGroups(groupByEvent(data.tickets ?? []))
        setLoading(false)
      })
      .catch(() => {
        setError('Failed to load tickets.')
        setLoading(false)
      })
  }, [isLoaded, isSignedIn])

  return (
    <div className="px-5 pt-6 pb-10">
      <div className="mb-8">
        <p className="font-body text-xs uppercase tracking-[0.2em] text-zinc-500 mb-1">My Account</p>
        <h1 className="font-display font-black uppercase text-3xl text-white leading-tight">My Tickets</h1>
      </div>

      {loading && (
        <div className="space-y-4 max-w-2xl">
          {[1, 2].map((i) => (
            <div key={i} className="bg-zinc-900 border border-zinc-800 rounded-2xl h-28 animate-pulse" />
          ))}
        </div>
      )}

      {error && (
        <div className="bg-zinc-900 border border-zinc-800 rounded-2xl px-5 py-6 max-w-2xl">
          <p className="font-body text-sm text-red-400">{error}</p>
        </div>
      )}

      {!loading && !error && groups.length === 0 && (
        <div className="bg-zinc-900 border border-zinc-800 rounded-2xl px-5 py-10 max-w-2xl text-center">
          <p className="font-display font-black uppercase text-2xl text-white mb-2">No tickets yet</p>
          <p className="font-body text-sm text-zinc-500 mb-6">When you buy tickets they&apos;ll show up here.</p>
          <Link
            href="/"
            className="inline-flex items-center h-10 px-6 font-body text-xs font-semibold uppercase tracking-[0.15em] text-white bg-[#CC0000] hover:bg-red-700 transition-colors"
          >
            Browse Events
          </Link>
        </div>
      )}

      {!loading && groups.length > 0 && (
        <div className="space-y-8 max-w-2xl">
          {groups.map((group) => {
            const dateLabel = group.eventDate
              ? formatChicagoDate(new Date(group.eventDate), { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' })
              : null
            return (
              <div key={`${group.eventName}__${group.eventDate}`}>
                <div className="mb-3">
                  <h2 className="font-display font-black uppercase text-white text-xl leading-tight">{group.eventName}</h2>
                  {dateLabel && <p className="font-body text-xs text-zinc-500 mt-0.5">{dateLabel}</p>}
                </div>
                <div className="space-y-3">
                  {group.tickets.map((ticket) => (
                    <TicketCard key={ticket.id} ticket={ticket} />
                  ))}
                </div>
              </div>
            )
          })}
        </div>
      )}
    </div>
  )
}
