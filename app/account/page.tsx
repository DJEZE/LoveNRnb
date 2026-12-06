'use client'

import { useEffect, useState } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import Link from 'next/link'
import { Navigation } from '@/components/Navigation'
import { Footer } from '@/components/Footer'

type Customer = {
  id: string
  name: string
  email: string
  phone: string | null
  city: string | null
  emailVerified: boolean
}

type OrderEvent = {
  id: string
  name: string
  slug: string
  startsAt: string
  heroImageUrl: string | null
  venue: { name: string; city: string; state: string }
}

type Order = {
  id: string
  publicNumber: string
  status: string
  totalCents: number
  createdAt: string
  event: OrderEvent
  items: { quantity: number; ticketType: { name: string } }[]
  tickets: { id: string; status: string }[]
}

export default function AccountPage() {
  const router = useRouter()
  const params = useSearchParams()
  const welcome = params.get('welcome')
  const reset = params.get('reset')

  const [customer, setCustomer] = useState<Customer | null>(null)
  const [orders, setOrders] = useState<Order[]>([])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    fetch('/api/auth/customer/me', { credentials: 'include' })
      .then((r) => r.json())
      .then((data: { customer: Customer | null }) => {
        if (!data.customer) { router.push('/account/login?redirect=/account'); return }
        setCustomer(data.customer)
        setLoading(false)
      })
      .catch(() => router.push('/account/login'))
  }, [router])

  useEffect(() => {
    if (!customer) return
    fetch('/api/customer/orders', { credentials: 'include' })
      .then((r) => r.json())
      .then((data: { orders: Order[] }) => setOrders(data.orders ?? []))
      .catch(() => {})
  }, [customer])

  if (loading) return <div className="min-h-screen bg-black flex items-center justify-center"><span className="text-zinc-500 text-sm">Loading…</span></div>
  if (!customer) return null

  const now = new Date()
  const upcoming = orders.filter((o) => o.status === 'paid' && new Date(o.event.startsAt) > now)
  const past = orders.filter((o) => o.status === 'paid' && new Date(o.event.startsAt) <= now)

  return (
    <div className="min-h-screen bg-black text-white">
      <Navigation />
      <div className="pt-24 pb-16 px-5 max-w-3xl mx-auto">
        {welcome && (
          <div className="mb-6 border border-[#CC0000]/30 bg-[#CC0000]/10 px-4 py-3 text-sm text-white">
            Welcome to LoveNRnB, {customer.name.split(' ')[0]}! Check your email to verify your account.
          </div>
        )}
        {reset && (
          <div className="mb-6 border border-green-800/30 bg-green-900/20 px-4 py-3 text-sm text-green-400">
            Password updated successfully.
          </div>
        )}
        {!customer.emailVerified && (
          <div className="mb-6 border border-amber-800/30 bg-amber-900/20 px-4 py-3 text-sm text-amber-300">
            Your email isn&apos;t verified yet.{' '}
            <button
              onClick={() => {
                void fetch('/api/auth/customer/verify-email', {
                  method: 'POST',
                  headers: { 'content-type': 'application/json' },
                  body: JSON.stringify({ resend: true }),
                  credentials: 'include',
                })
              }}
              className="underline"
            >
              Resend verification email
            </button>
          </div>
        )}

        <div className="flex items-start justify-between mb-8">
          <div>
            <h1 className="text-3xl font-bold">{customer.name}</h1>
            <p className="text-zinc-500 text-sm mt-1">{customer.email}</p>
          </div>
          <div className="flex gap-2">
            <Link href="/account/settings" className="border border-zinc-700 px-3 py-2 text-xs uppercase tracking-wider text-zinc-400 hover:text-white hover:border-white transition-colors">
              Settings
            </Link>
            <LogoutButton />
          </div>
        </div>

        {upcoming.length > 0 && (
          <section className="mb-10">
            <h2 className="text-xs uppercase tracking-wider text-zinc-500 mb-4">Upcoming events</h2>
            <div className="space-y-3">
              {upcoming.map((order) => <OrderCard key={order.id} order={order} />)}
            </div>
          </section>
        )}

        {upcoming.length === 0 && orders.length === 0 && (
          <div className="border border-zinc-800 p-8 text-center mb-10">
            <p className="text-zinc-500 mb-4">No tickets yet.</p>
            <Link href="/events" className="bg-[#CC0000] text-white px-6 py-3 text-sm font-semibold uppercase tracking-wider">Browse events</Link>
          </div>
        )}

        {past.length > 0 && (
          <section>
            <h2 className="text-xs uppercase tracking-wider text-zinc-500 mb-4">Past events</h2>
            <div className="space-y-3">
              {past.map((order) => <OrderCard key={order.id} order={order} past />)}
            </div>
          </section>
        )}
      </div>
      <Footer />
    </div>
  )
}

function OrderCard({ order, past }: { order: Order; past?: boolean }) {
  const eventDate = new Date(order.event.startsAt)
  const dateStr = eventDate.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' })
  const ticketCount = order.items.reduce((s, i) => s + i.quantity, 0)

  return (
    <Link href={`/account/tickets?order=${order.publicNumber}`} className={`block border p-4 hover:border-zinc-600 transition-colors ${past ? 'border-zinc-800' : 'border-zinc-700'}`}>
      <div className="flex items-start justify-between gap-4">
        <div>
          <p className={`font-semibold ${past ? 'text-zinc-400' : 'text-white'}`}>{order.event.name}</p>
          <p className="text-sm text-zinc-500 mt-0.5">{dateStr} · {order.event.venue.city}, {order.event.venue.state}</p>
          <p className="text-xs text-zinc-600 mt-1">{ticketCount} ticket{ticketCount !== 1 ? 's' : ''} · Order #{order.publicNumber}</p>
        </div>
        {!past && (
          <span className="shrink-0 bg-[#CC0000]/20 text-[#CC0000] text-xs px-2 py-1 font-medium">View tickets</span>
        )}
      </div>
    </Link>
  )
}

function LogoutButton() {
  const router = useRouter()
  async function logout() {
    await fetch('/api/auth/customer/logout', { method: 'POST', credentials: 'include' })
    router.push('/')
  }
  return (
    <button onClick={() => void logout()} className="border border-zinc-700 px-3 py-2 text-xs uppercase tracking-wider text-zinc-400 hover:text-white hover:border-white transition-colors">
      Sign out
    </button>
  )
}
