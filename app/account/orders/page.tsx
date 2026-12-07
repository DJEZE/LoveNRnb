import Link from 'next/link'
import { auth } from '@clerk/nextjs/server'
import { orderAccessWhere } from '@/lib/accounts/access'
import { viewerForClerkUser } from '@/lib/accounts/sync'
import { getPrisma } from '@/lib/tickets/db'
import { formatCents } from '@/lib/tickets/money'
import { formatChicagoDate } from '@/lib/tickets/zoned-time'

export const dynamic = 'force-dynamic'

export default async function OrdersPage() {
  let orders: {
    id: string
    publicNumber: string
    totalCents: number
    status: string
    event: { name: string; slug: string; startsAt: Date }
  }[] = []
  try {
    const { userId } = await auth()
    const viewer = userId ? await viewerForClerkUser(userId) : null
    if (viewer && !viewer.deleted) {
      orders = await getPrisma().order.findMany({
        where: orderAccessWhere(viewer),
        include: { event: { select: { name: true, slug: true, startsAt: true } } },
        orderBy: { createdAt: 'desc' },
        take: 50,
      })
    }
  } catch (error) {
    console.error(JSON.stringify({
      level: 'error',
      msg: 'account_orders_unavailable',
      error: error instanceof Error ? error.message : 'orders failed',
    }))
  }

  return (
    <div className="px-5 pt-6 pb-10 max-w-2xl">
      <p className="font-body text-xs uppercase tracking-[0.2em] text-zinc-500 mb-1">My Account</p>
      <h1 className="font-display font-black uppercase text-3xl text-white leading-tight mb-6">Orders</h1>
      {orders.length === 0 ? (
        <p className="font-body text-sm text-zinc-400">
          No orders on this account yet. Guest orders stay separate until you <Link className="underline" href="/account/claim">claim them</Link>.
        </p>
      ) : (
        <ul className="space-y-3">
          {orders.map((order) => (
            <li key={order.id} className="border border-zinc-800 bg-zinc-900 rounded-2xl px-5 py-4">
              <p className="font-body text-sm text-white">{order.event.name}</p>
              <p className="font-body text-xs text-zinc-500 mt-1">
                {order.publicNumber} · {formatChicagoDate(order.event.startsAt, { month: 'short', day: 'numeric', year: 'numeric' })} · {formatCents(order.totalCents)} · {order.status}
              </p>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
