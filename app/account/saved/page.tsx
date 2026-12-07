import Link from 'next/link'
import { auth } from '@clerk/nextjs/server'
import { viewerForClerkUser } from '@/lib/accounts/sync'
import { getPrisma } from '@/lib/tickets/db'
import { formatChicagoDate } from '@/lib/tickets/zoned-time'

export const dynamic = 'force-dynamic'

export default async function SavedEventsPage() {
  let saved: {
    id: string
    event: { name: string; slug: string; startsAt: Date }
  }[] = []
  try {
    const { userId } = await auth()
    const viewer = userId ? await viewerForClerkUser(userId) : null
    if (viewer && !viewer.deleted && viewer.customerId) {
      saved = await getPrisma().savedEvent.findMany({
        where: { customerId: viewer.customerId },
        include: { event: { select: { name: true, slug: true, startsAt: true } } },
        orderBy: { createdAt: 'desc' },
      })
    }
  } catch (error) {
    console.error(JSON.stringify({
      level: 'error',
      msg: 'account_saved_events_unavailable',
      error: error instanceof Error ? error.message : 'saved events failed',
    }))
  }

  return (
    <div className="px-5 pt-6 pb-10 max-w-2xl">
      <p className="font-body text-xs uppercase tracking-[0.2em] text-zinc-500 mb-1">My Account</p>
      <h1 className="font-display font-black uppercase text-3xl text-white leading-tight mb-6">Saved events</h1>
      {saved.length === 0 ? (
        <p className="font-body text-sm text-zinc-400">Save an event while you are signed in and it will show up here.</p>
      ) : (
        <ul className="space-y-3">
          {saved.map((row) => (
            <li key={row.id}>
              <Link href={`/e/${row.event.slug}`} className="block border border-zinc-800 bg-zinc-900 rounded-2xl px-5 py-4 hover:border-zinc-600">
                <p className="font-body text-sm text-white">{row.event.name}</p>
                <p className="font-body text-xs text-zinc-500 mt-1">
                  {formatChicagoDate(row.event.startsAt, { month: 'short', day: 'numeric', year: 'numeric' })}
                </p>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
