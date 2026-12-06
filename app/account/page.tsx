import { currentUser } from '@clerk/nextjs/server'
import { redirect } from 'next/navigation'
import { UserButton } from '@clerk/nextjs'
import Link from 'next/link'
import { getPrisma } from '@/lib/tickets/db'

export default async function AccountPage() {
  const user = await currentUser()
  if (!user) redirect('/sign-in')

  const prisma = getPrisma()
  const orders = await prisma.order.findMany({
    where: {
      OR: [
        { clerkUserId: user.id },
        { email: user.emailAddresses[0]?.emailAddress ?? '' },
      ],
      status: 'paid',
    },
    include: {
      event: { select: { name: true, startsAt: true, slug: true } },
      items: { include: { ticketType: { select: { name: true } } } },
    },
    orderBy: { createdAt: 'desc' },
    take: 50,
  }).catch(() => [])

  const now = new Date()
  const upcoming = orders.filter((o) => o.event && o.event.startsAt > now)
  const past = orders.filter((o) => !o.event || o.event.startsAt <= now)

  return (
    <div className="min-h-screen bg-black text-white">
      <div className="mx-auto max-w-2xl px-4 py-12">
        <div className="mb-8 flex items-center justify-between">
          <div>
            <h1 className="font-display text-2xl font-black uppercase">My Account</h1>
            <p className="mt-1 font-body text-sm text-white/50">
              {user.firstName} {user.lastName} · {user.emailAddresses[0]?.emailAddress}
            </p>
          </div>
          <UserButton afterSignOutUrl="/" />
        </div>

        <Link
          href="/account/tickets"
          className="mb-6 flex items-center justify-between rounded-xl border border-white/10 bg-white/[0.04] p-4 hover:bg-white/[0.07] transition-colors"
        >
          <div>
            <p className="font-body text-sm font-semibold text-white">My Tickets</p>
            <p className="mt-0.5 font-body text-xs text-white/50">View QR codes for all your tickets</p>
          </div>
          <span className="font-body text-xs text-white/40">→</span>
        </Link>

        {upcoming.length > 0 && (
          <div className="mb-6">
            <h2 className="mb-3 font-body text-xs font-semibold uppercase tracking-[0.16em] text-white/40">Upcoming Events</h2>
            <div className="space-y-3">
              {upcoming.map((order) => (
                <div key={order.id} className="rounded-xl border border-white/10 bg-white/[0.04] p-4">
                  <p className="font-body text-sm font-semibold text-white">{order.event?.name}</p>
                  <p className="mt-1 font-body text-xs text-white/50">
                    Order #{order.publicNumber} · {order.items.map((i) => i.ticketType.name).join(', ')}
                  </p>
                  <Link href={`/account/tickets?order=${order.publicNumber}`} className="mt-2 inline-block font-body text-xs text-[#CC0000] hover:underline">
                    View tickets →
                  </Link>
                </div>
              ))}
            </div>
          </div>
        )}

        {past.length > 0 && (
          <div>
            <h2 className="mb-3 font-body text-xs font-semibold uppercase tracking-[0.16em] text-white/40">Past Events</h2>
            <div className="space-y-3">
              {past.map((order) => (
                <div key={order.id} className="rounded-xl border border-white/10 bg-white/[0.04] p-4 opacity-60">
                  <p className="font-body text-sm font-semibold text-white">{order.event?.name}</p>
                  <p className="mt-1 font-body text-xs text-white/50">
                    Order #{order.publicNumber} · {order.items.map((i) => i.ticketType.name).join(', ')}
                  </p>
                </div>
              ))}
            </div>
          </div>
        )}

        {orders.length === 0 && (
          <div className="rounded-xl border border-white/10 bg-white/[0.04] p-8 text-center">
            <p className="font-body text-sm text-white/50">No orders yet.</p>
            <Link href="/events" className="mt-3 inline-block font-body text-xs text-[#CC0000] hover:underline">Browse events →</Link>
          </div>
        )}
      </div>
    </div>
  )
}
