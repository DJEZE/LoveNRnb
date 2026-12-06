'use client'

import { useUser } from '@clerk/nextjs'
import { useEffect, useState } from 'react'
import Image from 'next/image'
import Link from 'next/link'

type TicketRow = {
  id: string
  orderPublicNumber: number
  eventName: string
  eventDate: string | null
  ticketTypeName: string
  admits: number
  signedToken: string | null
}

export default function TicketsPage() {
  const { user, isLoaded } = useUser()
  const [tickets, setTickets] = useState<TicketRow[]>([])
  const [loading, setLoading] = useState(true)
  const [expanded, setExpanded] = useState<string | null>(null)

  useEffect(() => {
    if (!isLoaded) return
    fetch('/api/customer/tickets', { credentials: 'include' })
      .then((r) => r.json())
      .then((d: { tickets?: TicketRow[] }) => setTickets(d.tickets ?? []))
      .catch(() => {})
      .finally(() => setLoading(false))
  }, [isLoaded])

  if (!isLoaded || loading) {
    return (
      <div className="min-h-screen bg-black flex items-center justify-center">
        <p className="font-body text-sm text-white/40">Loading tickets…</p>
      </div>
    )
  }

  if (!user) {
    return (
      <div className="min-h-screen bg-black flex items-center justify-center">
        <p className="font-body text-sm text-white/40">Sign in to view your tickets.</p>
      </div>
    )
  }

  return (
    <div className="min-h-screen bg-black text-white">
      <div className="mx-auto max-w-2xl px-4 py-12">
        <div className="mb-6 flex items-center gap-3">
          <Link href="/account" className="font-body text-xs text-white/40 hover:text-white">← Account</Link>
          <h1 className="font-display text-2xl font-black uppercase">My Tickets</h1>
        </div>

        {tickets.length === 0 ? (
          <div className="rounded-xl border border-white/10 bg-white/[0.04] p-8 text-center">
            <p className="font-body text-sm text-white/50">No tickets yet.</p>
            <Link href="/events" className="mt-3 inline-block font-body text-xs text-[#CC0000] hover:underline">Browse events →</Link>
          </div>
        ) : (
          <div className="space-y-3">
            {tickets.map((ticket) => {
              const encodedToken = ticket.signedToken ? encodeURIComponent(ticket.signedToken) : null
              const isOpen = expanded === ticket.id
              return (
                <div key={ticket.id} className="rounded-xl border border-white/10 bg-white/[0.04] p-4">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <p className="font-body text-sm font-semibold text-white">{ticket.eventName}</p>
                      {ticket.eventDate && (
                        <p className="mt-0.5 font-body text-xs text-white/50">
                          {new Date(ticket.eventDate).toLocaleDateString('en-US', { weekday: 'short', month: 'long', day: 'numeric' })}
                        </p>
                      )}
                      <p className="mt-0.5 font-body text-xs text-white/50">
                        {ticket.ticketTypeName}{ticket.admits > 1 ? ` · ${ticket.admits} guests` : ''} · #{ticket.orderPublicNumber}
                      </p>
                    </div>
                    {encodedToken && (
                      <button
                        onClick={() => setExpanded(isOpen ? null : ticket.id)}
                        className="shrink-0 font-body text-xs text-[#CC0000] hover:underline"
                      >
                        {isOpen ? 'Hide QR' : 'Show QR'}
                      </button>
                    )}
                  </div>
                  {isOpen && encodedToken && (
                    <div className="mt-4 flex flex-col items-center gap-3">
                      <div className="bg-white p-3 rounded">
                        <Image
                          src={`/api/tickets/qr/${encodedToken}`}
                          alt="Ticket QR code"
                          width={200}
                          height={200}
                          unoptimized
                        />
                      </div>
                      <Link href={`/pass/${encodedToken}`} className="font-body text-xs text-white/50 hover:text-white underline">
                        Full ticket →
                      </Link>
                    </div>
                  )}
                </div>
              )
            })}
          </div>
        )}
      </div>
    </div>
  )
}
