import { cookies } from 'next/headers'
import { redirect } from 'next/navigation'
import Link from 'next/link'
import { verifySession, SESSION_COOKIE } from '@/lib/admin/auth'
import { getPrisma } from '@/lib/tickets/db'
import { formatCents } from '@/lib/tickets/money'

export const dynamic = 'force-dynamic'

export default async function AdminHomePage() {
  const token = cookies().get(SESSION_COOKIE)?.value ?? ''
  const adminUser = await verifySession(token)
  if (!adminUser) redirect('/admin/login')

  // Derive display name from email: eze@lovenrnb.com → Eze
  const displayName = adminUser.email.split('@')[0]
    .replace(/[._-]/g, ' ')
    .split(' ')
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(' ')

  const prisma = getPrisma()
  const now = new Date()

  const [events, orderAgg, ticketCount] = await Promise.all([
    prisma.event.findMany({
      orderBy: { startsAt: 'desc' },
      take: 20,
      include: { venue: { select: { name: true, city: true, state: true } } },
    }),
    prisma.order.aggregate({
      where: { status: { in: ['paid', 'partially_refunded'] } },
      _sum: { totalCents: true },
    }),
    prisma.ticket.count({
      where: { status: { in: ['issued', 'checked_in'] } },
    }),
  ])

  const [refundAgg] = await Promise.all([
    prisma.refund.aggregate({ _sum: { amountCents: true } }),
  ])

  const grossRevenue = orderAgg._sum.totalCents ?? 0
  const refunded = refundAgg._sum.amountCents ?? 0
  const netRevenue = grossRevenue - refunded

  const upcomingCount = events.filter((e) => new Date(e.startsAt) > now).length
  const totalCount = events.length

  return (
    <div className="min-h-screen bg-black text-white">
      {/* Top bar */}
      <div className="flex items-center justify-between px-5 pt-6 pb-4">
        <h1 className="text-base font-semibold text-white">Home</h1>
        <div className="flex items-center gap-4">
          <Link href="/admin/events" aria-label="Events">
            <svg className="w-5 h-5 text-zinc-400 hover:text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.8} d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z" />
            </svg>
          </Link>
          <Link href="/admin/analytics" aria-label="Analytics">
            <svg className="w-5 h-5 text-zinc-400 hover:text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.8} d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z" />
            </svg>
          </Link>
        </div>
      </div>

      <div className="px-5 pb-10">
        {/* Welcome */}
        <div className="mb-6">
          <h2 className="text-2xl font-bold text-white mb-0.5">Welcome back, {displayName} .</h2>
          <p className="text-zinc-500 text-sm">
            {upcomingCount > 0
              ? `You have ${upcomingCount} upcoming event${upcomingCount > 1 ? 's' : ''}.`
              : 'No upcoming events.'}
          </p>
        </div>

        {/* Quick actions */}
        <div className="flex gap-2 mb-6">
          <Link
            href="/admin/events/new"
            className="flex items-center gap-2 bg-white text-black font-semibold text-sm px-5 py-2.5 rounded-xl hover:bg-zinc-100 transition-colors"
          >
            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z" />
            </svg>
            Create event
          </Link>
          <Link
            href="/admin/analytics"
            className="flex items-center justify-center w-10 h-10 bg-zinc-900 border border-zinc-800 rounded-xl hover:bg-zinc-800 transition-colors"
            aria-label="Analytics"
          >
            <svg className="w-4 h-4 text-zinc-300" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.8} d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z" />
            </svg>
          </Link>
          <Link
            href="/admin/analytics"
            className="flex items-center justify-center w-10 h-10 bg-zinc-900 border border-zinc-800 rounded-xl hover:bg-zinc-800 transition-colors"
            aria-label="Revenue"
          >
            <svg className="w-4 h-4 text-zinc-300" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.8} d="M12 8c-1.657 0-3 .895-3 2s1.343 2 3 2 3 .895 3 2-1.343 2-3 2m0-8c1.11 0 2.08.402 2.599 1M12 8V7m0 1v8m0 0v1m0-1c-1.11 0-2.08-.402-2.599-1M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
            </svg>
          </Link>
        </div>

        {/* Stats cards */}
        <div className="space-y-2 mb-8">
          <div className="bg-zinc-900 border border-zinc-800 rounded-2xl px-5 py-4 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <span className="text-white text-sm font-medium">Net revenue</span>
              <svg className="w-3.5 h-3.5 text-zinc-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
              </svg>
            </div>
            <span className="text-white font-semibold text-base">{formatCents(netRevenue)}</span>
          </div>
          <div className="bg-zinc-900 border border-zinc-800 rounded-2xl px-5 py-4 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <span className="text-white text-sm font-medium">Tickets sold</span>
              <svg className="w-3.5 h-3.5 text-zinc-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
              </svg>
            </div>
            <span className="text-white font-semibold text-base">{ticketCount.toLocaleString()}</span>
          </div>
        </div>

        {/* Events grid */}
        <div className="flex items-center justify-between mb-4">
          <span className="text-white font-semibold text-base">
            Events <span className="text-zinc-500 font-normal">{totalCount}</span>
          </span>
          <Link href="/admin/events" className="bg-zinc-900 border border-zinc-800 text-white text-sm font-medium px-4 py-2 rounded-xl hover:bg-zinc-800 transition-colors">
            View all
          </Link>
        </div>

        {events.length === 0 ? (
          <div className="bg-zinc-900 border border-zinc-800 rounded-2xl p-8 text-center">
            <p className="text-zinc-500 text-sm">No events yet.</p>
            <Link href="/admin/events/new" className="inline-block mt-3 text-sm text-[#CC0000] hover:underline">
              Create your first event →
            </Link>
          </div>
        ) : (
          <div className="grid grid-cols-2 gap-3">
            {events.map((event) => (
              <Link key={event.id} href={`/admin/events/${event.id}`} className="block group">
                <div className="relative aspect-[3/4] rounded-2xl overflow-hidden bg-zinc-900">
                  {event.heroImageUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={event.heroImageUrl}
                      alt={event.name}
                      className="w-full h-full object-cover object-center group-hover:scale-105 transition-transform duration-300"
                    />
                  ) : (
                    <div className="w-full h-full flex items-center justify-center bg-zinc-900 p-4">
                      <span className="text-zinc-600 text-xs font-medium text-center uppercase tracking-wider leading-tight">
                        {event.name}
                      </span>
                    </div>
                  )}
                  {/* Gradient overlay with event info */}
                  <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-transparent to-transparent" />
                  <div className="absolute bottom-0 left-0 right-0 p-3">
                    <p className="text-white text-xs font-semibold leading-tight line-clamp-2">{event.name}</p>
                    <p className="text-zinc-400 text-xs mt-0.5">
                      {new Date(event.startsAt).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}
                    </p>
                  </div>
                  {/* Status badge */}
                  {event.status !== 'published' && (
                    <div className="absolute top-2 right-2">
                      <span className="bg-black/60 text-zinc-400 text-xs px-2 py-0.5 rounded-full border border-zinc-700">
                        {event.status}
                      </span>
                    </div>
                  )}
                </div>
              </Link>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}
