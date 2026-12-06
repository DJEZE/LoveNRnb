'use client'

import { useEffect, useState } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import Link from 'next/link'
import { Navigation } from '@/components/Navigation'
import { Footer } from '@/components/Footer'
import Image from 'next/image'

type Ticket = {
  id: string
  status: string
  ownerName: string
  issuedAt: string
  checkedInAt: string | null
  signedToken: string | null
  ticketType: { name: string; admits: number }
  event: { id: string; name: string; slug: string; startsAt: string; venue: { name: string; city: string; state: string } }
  order: { publicNumber: string }
}

export default function TicketsPage() {
  const router = useRouter()
  const params = useSearchParams()
  const orderFilter = params.get('order')

  const [tickets, setTickets] = useState<Ticket[]>([])
  const [loading, setLoading] = useState(true)
  const [authed, setAuthed] = useState(false)

  useEffect(() => {
    fetch('/api/auth/customer/me', { credentials: 'include' })
      .then((r) => r.json())
      .then((data: { customer: unknown }) => {
        if (!data.customer) { router.push('/account/login?redirect=/account/tickets'); return }
        setAuthed(true)
        const url = orderFilter ? `/api/customer/tickets?order=${orderFilter}` : '/api/customer/tickets'
        return fetch(url, { credentials: 'include' }).then((r) => r.json())
      })
      .then((data: { tickets: Ticket[] } | undefined) => {
        if (data?.tickets) setTickets(data.tickets)
        setLoading(false)
      })
      .catch(() => router.push('/account/login'))
  }, [router, orderFilter])

  if (loading) return <div className="min-h-screen bg-black flex items-center justify-center"><span className="text-zinc-500 text-sm">Loading…</span></div>
  if (!authed) return null

  return (
    <div className="min-h-screen bg-black text-white">
      <Navigation />
      <div className="pt-24 pb-16 px-5 max-w-2xl mx-auto">
        <div className="flex items-center gap-4 mb-8">
          <Link href="/account" className="text-zinc-500 hover:text-white text-sm">← Dashboard</Link>
          <h1 className="text-2xl font-bold">
            {orderFilter ? `Order #${orderFilter}` : 'My Tickets'}
          </h1>
        </div>

        {tickets.length === 0 ? (
          <div className="border border-zinc-800 p-8 text-center">
            <p className="text-zinc-500 mb-4">No tickets found.</p>
            <Link href="/events" className="bg-[#CC0000] text-white px-6 py-3 text-sm font-semibold uppercase tracking-wider">Browse events</Link>
          </div>
        ) : (
          <div className="space-y-4">
            {tickets.map((ticket) => <TicketCard key={ticket.id} ticket={ticket} />)}
          </div>
        )}
      </div>
      <Footer />
    </div>
  )
}

function TicketCard({ ticket }: { ticket: Ticket }) {
  const [showQr, setShowQr] = useState(false)
  const eventDate = new Date(ticket.event.startsAt)
  const dateStr = eventDate.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' })
  const isCheckedIn = ticket.status === 'checked_in'
  const passUrl = ticket.signedToken ? `/pass/${encodeURIComponent(ticket.signedToken)}` : null

  return (
    <div className={`border ${isCheckedIn ? 'border-zinc-800' : 'border-zinc-700'} overflow-hidden`}>
      <div className="p-4">
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className={`font-semibold ${isCheckedIn ? 'text-zinc-500' : 'text-white'}`}>{ticket.event.name}</p>
            <p className="text-sm text-zinc-500 mt-0.5">{dateStr}</p>
            <p className="text-sm text-zinc-500">{ticket.event.venue.name} · {ticket.event.venue.city}, {ticket.event.venue.state}</p>
            <p className="text-xs text-zinc-600 mt-2">{ticket.ticketType.name} · Order #{ticket.order.publicNumber}</p>
            {ticket.ticketType.admits > 1 && <p className="text-xs text-zinc-600">Admits {ticket.ticketType.admits}</p>}
          </div>
          <div className="shrink-0 text-right">
            {isCheckedIn ? (
              <span className="bg-green-900/40 text-green-400 text-xs px-2 py-1 font-medium">Checked in</span>
            ) : (
              <span className="bg-zinc-800 text-zinc-300 text-xs px-2 py-1 font-medium">Valid</span>
            )}
          </div>
        </div>

        {!isCheckedIn && ticket.signedToken && (
          <div className="mt-4 flex flex-wrap gap-2">
            <button
              onClick={() => setShowQr(!showQr)}
              className="border border-zinc-700 px-3 py-2 text-xs uppercase tracking-wider text-zinc-300 hover:border-white hover:text-white transition-colors"
            >
              {showQr ? 'Hide QR' : 'Show QR code'}
            </button>
            {passUrl && (
              <Link href={passUrl} target="_blank" className="border border-[#CC0000]/50 px-3 py-2 text-xs uppercase tracking-wider text-[#CC0000] hover:border-[#CC0000] transition-colors">
                Full ticket
              </Link>
            )}
          </div>
        )}
      </div>

      {showQr && ticket.signedToken && (
        <div className="border-t border-zinc-800 bg-white p-6 flex justify-center">
          <Image
            src={`/api/tickets/qr/${encodeURIComponent(ticket.signedToken)}`}
            alt="Ticket QR code"
            width={200}
            height={200}
            className="block"
            unoptimized
          />
        </div>
      )}
    </div>
  )
}
