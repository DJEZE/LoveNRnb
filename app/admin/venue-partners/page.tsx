import Link from 'next/link'
import { requireAdminPage } from '@/lib/admin/page-guard'
import { getPrisma } from '@/lib/tickets/db'
import { loadProfiles } from '@/lib/partners/store'
import { saveProfileAction } from '@/lib/partners/admin-actions'

export const dynamic = 'force-dynamic'

export default async function VenuePartnersAdmin() {
  await requireAdminPage()
  const [venues, profiles] = await Promise.all([
    getPrisma().venue.findMany({ select: { id: true, name: true, city: true, state: true, _count: { select: { events: true } } }, orderBy: { name: 'asc' } }),
    loadProfiles(),
  ])
  const byVenue = new Map(profiles.map((p) => [p.venueId, p]))
  const partners = venues.filter((v) => byVenue.has(v.id))
  const others = venues.filter((v) => !byVenue.has(v.id))
  const input = 'rounded-lg border border-zinc-700 bg-zinc-900 px-3 py-2 text-sm text-white'

  return (
    <div className="mx-auto max-w-5xl px-4 py-6">
      <h1 className="mb-1 text-2xl font-bold text-white">Venue partners</h1>
      <p className="mb-6 text-sm text-zinc-400">Give a venue&apos;s owner a read-only dashboard of every event at that venue. Events are matched by the venue picked on the event, so new events show up on their own.</p>

      {profiles.length === 0 && (
        <p className="mb-6 rounded-xl border border-amber-700 bg-amber-950/40 px-4 py-3 text-sm text-amber-200">
          If saving fails, run the SQL in prisma/migrations/20261223000000_venue_partner_portal/migration.sql in Neon first.
        </p>
      )}

      <div className="mb-8 grid gap-3">
        {partners.map((v) => {
          const p = byVenue.get(v.id)!
          return (
            <Link key={v.id} href={`/admin/venue-partners/${v.id}`} className="flex items-center justify-between rounded-xl border border-zinc-800 bg-zinc-900 px-4 py-3 hover:border-zinc-600">
              <div>
                <p className="font-semibold text-white">{p.displayName}</p>
                <p className="text-xs text-zinc-500">{v.city}, {v.state} · {v._count.events} events{p.active ? '' : ' · switched off'}</p>
              </div>
              <span className="text-sm text-zinc-400">Manage →</span>
            </Link>
          )
        })}
        {partners.length === 0 && <p className="text-sm text-zinc-500">No venue partners yet.</p>}
      </div>

      <section className="rounded-xl border border-zinc-800 bg-zinc-900/60 p-4">
        <h2 className="mb-3 text-sm font-semibold uppercase tracking-wider text-zinc-400">Make a venue a partner</h2>
        <form action={saveProfileAction} className="flex flex-wrap items-end gap-2">
          <select name="venueId" required className={input}>
            {others.map((v) => <option key={v.id} value={v.id}>{v.name} — {v.city} ({v._count.events} events)</option>)}
          </select>
          <input name="displayName" placeholder="Display name (optional)" className={input} />
          <input name="capacity" inputMode="numeric" placeholder="Capacity" className={`${input} w-28`} />
          <input name="agePolicy" placeholder="Age policy, e.g. 21+" className={`${input} w-40`} />
          <input type="hidden" name="active" value="1" />
          <button className="rounded-lg bg-white px-4 py-2 text-sm font-semibold text-black">Add</button>
        </form>
      </section>
    </div>
  )
}
