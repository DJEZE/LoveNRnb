import { notRecurring } from '@/lib/fiftyfridays/config'
import Link from 'next/link'
import { requireAdminPage } from '@/lib/admin/page-guard'
import { getPrisma } from '@/lib/tickets/db'
import { utcToZonedInput } from '@/lib/tickets/zoned-time'
import { saveGuestlistSettingsAction, savePromoterAction, saveSectionAction, updateRequestAction } from '@/lib/nightlife/admin-actions'
import { guestlistState, promoterEarnings, REQUEST_KIND_LABEL, REQUEST_STATUSES, reservationQuote, sectionsLeft, usd } from '@/lib/nightlife/rules'
import { bookedBySection, guestlistHeadcount, loadPromoters, loadRequests, loadSections, loadSettings, nightlifeReady } from '@/lib/nightlife/store'

export const dynamic = 'force-dynamic'

const input = 'rounded-lg border border-zinc-700 bg-zinc-900 px-3 py-2 text-sm text-white'
const btn = 'rounded-lg bg-white px-3 py-2 text-sm font-semibold text-black'

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="mb-6 rounded-xl border border-zinc-800 bg-zinc-900/60 p-4">
      <h2 className="mb-3 text-sm font-semibold uppercase tracking-wider text-zinc-400">{title}</h2>
      {children}
    </section>
  )
}

export default async function NightlifeAdmin({ searchParams }: { searchParams: Promise<{ event?: string; tab?: string }> }) {
  await requireAdminPage()
  const sp = await searchParams
  const ready = await nightlifeReady()
  const events = await getPrisma().event.findMany({
    where: { startsAt: { gte: new Date(Date.now() - 2 * 86_400_000) }, isSample: false, status: { not: 'cancelled' }, ...notRecurring },
    select: { id: true, name: true, startsAt: true, status: true, venue: { select: { name: true, timezone: true } } },
    orderBy: { startsAt: 'asc' },
    take: 100,
  })
  const tab = sp.tab === 'promoters' || sp.tab === 'inbox' ? sp.tab : 'event'
  const event = events.find((e) => e.id === sp.event) ?? events[0]
  const tz = event?.venue.timezone ?? 'America/Chicago'
  const promoters = await loadPromoters()
  const promoterName = new Map(promoters.map((p) => [p.id, p.name]))

  const tabs = [
    { key: 'event', label: 'Event night' },
    { key: 'inbox', label: 'Team & contact inbox' },
    { key: 'promoters', label: 'Promoters' },
  ]

  return (
    <div className="mx-auto max-w-6xl px-4 py-6 text-white">
      <h1 className="text-2xl font-bold">Nightlife</h1>
      <p className="mb-4 mt-1 text-sm text-zinc-400">Guestlists, VIP sections, reservations and promoters. Separate from ticket sales and their reports.</p>
      {!ready && <p className="mb-4 rounded-lg border border-amber-700 bg-amber-950/40 px-3 py-2 text-sm text-amber-200">Run prisma/migrations/20261226000000_nightlife/migration.sql in Neon to turn this on.</p>}
      <nav className="mb-6 flex gap-2">
        {tabs.map((t) => <Link key={t.key} href={`/admin/nightlife?tab=${t.key}${event ? `&event=${event.id}` : ''}`} className={`rounded-full px-3 py-1.5 text-xs ${tab === t.key ? 'bg-white text-black' : 'bg-zinc-900 text-zinc-300'}`}>{t.label}</Link>)}
      </nav>

      {tab === 'event' && (
        !event ? <p className="text-sm text-zinc-500">No upcoming events.</p> : await EventNight({ event, tz, events, promoterName })
      )}
      {tab === 'inbox' && await Inbox({ promoterName })}
      {tab === 'promoters' && await Promoters({ promoters })}
    </div>
  )
}

async function EventNight({ event, tz, events, promoterName }: {
  event: { id: string; name: string; startsAt: Date; venue: { name: string; timezone: string } }
  tz: string
  events: { id: string; name: string; startsAt: Date }[]
  promoterName: Map<string, string>
}) {
  const [settings, sections, booked, headcount, requests] = await Promise.all([
    loadSettings(event.id), loadSections([event.id]), bookedBySection([event.id]), guestlistHeadcount(event.id), loadRequests({ eventId: event.id }),
  ])
  const state = guestlistState(settings, event.startsAt, new Date(), headcount, 0)
  const guestlist = requests.filter((r) => r.kind === 'guestlist')
  const reservations = requests.filter((r) => r.kind !== 'guestlist')
  const sectionName = new Map(sections.map((s) => [s.id, s]))
  const date = (d: Date) => new Intl.DateTimeFormat('en-US', { timeZone: tz, weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }).format(d)

  return (
    <>
      <form className="mb-6 flex items-center gap-2">
        <input type="hidden" name="tab" value="event" />
        <select name="event" defaultValue={event.id} className={input}>
          {events.map((e) => <option key={e.id} value={e.id}>{date(e.startsAt)} · {e.name}</option>)}
        </select>
        <button className={btn}>Open</button>
      </form>

      <Section title={`Guestlist · ${headcount} guests · ${state.open ? 'open' : 'closed'}`}>
        <form action={saveGuestlistSettingsAction} className="mb-4 flex flex-wrap items-end gap-2">
          <input type="hidden" name="eventId" value={event.id} />
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="open" defaultChecked={settings?.guestlistOpen ?? true} /> Guestlist open</label>
          <label className="text-xs text-zinc-400">Cutoff (venue time)<input type="datetime-local" name="cutoff" defaultValue={settings?.guestlistCutoffAt ? utcToZonedInput(settings.guestlistCutoffAt, tz) : ''} className={`${input} mt-1 block`} /></label>
          <label className="text-xs text-zinc-400">Max guests<input name="cap" defaultValue={settings?.guestlistCap ?? ''} className={`${input} mt-1 block w-24`} /></label>
          <label className="text-xs text-zinc-400">Note shown to guests<input name="note" defaultValue={settings?.guestlistNote ?? ''} className={`${input} mt-1 block w-64`} /></label>
          <button className={btn}>Save</button>
        </form>
        <p className="mb-3 text-xs text-zinc-500">No cutoff set = closes at the event start time. The whole cutoff minute counts (10:30 PM closes at 10:31).</p>
        <RequestTable rows={guestlist} sectionName={sectionName} promoterName={promoterName} date={date} />
      </Section>

      <Section title="VIP sections">
        <table className="mb-4 w-full text-sm">
          <thead><tr className="text-left text-xs uppercase text-zinc-500"><th className="py-1">Section</th><th>Guests</th><th>Fee</th><th>Bottle min</th><th>Booked</th><th>Left</th><th /></tr></thead>
          <tbody>
            {sections.map((s) => (
              <tr key={s.id} className="border-t border-zinc-800">
                <td className="py-2">{s.name}{!s.active && <span className="ml-1 text-xs text-red-400">off</span>}</td>
                <td>{s.capacity}</td><td>{usd(s.reservationFeeCents)}{s.birthdayFeeWaived && <span className="text-xs text-zinc-500"> (birthday waived)</span>}</td>
                <td>{usd(s.bottleMinimumCents)}</td><td>{booked.get(s.id) ?? 0}</td><td>{sectionsLeft(s, booked.get(s.id) ?? 0)}</td>
                <td className="text-right"><details><summary className="cursor-pointer text-xs text-zinc-400">Edit</summary><SectionForm eventId={event.id} s={s} /></details></td>
              </tr>
            ))}
          </tbody>
        </table>
        <details><summary className="cursor-pointer text-sm">Add a section</summary><SectionForm eventId={event.id} /></details>
      </Section>

      <Section title={`Reservations & birthdays · ${reservations.length}`}>
        <RequestTable rows={reservations} sectionName={sectionName} promoterName={promoterName} date={date} />
      </Section>
    </>
  )
}

function SectionForm({ eventId, s }: { eventId: string; s?: Awaited<ReturnType<typeof loadSections>>[number] }) {
  return (
    <form action={saveSectionAction} className="mt-2 flex flex-wrap items-end gap-2 text-left">
      <input type="hidden" name="eventId" value={eventId} />
      {s && <input type="hidden" name="id" value={s.id} />}
      <label className="text-xs text-zinc-400">Name<input name="name" required defaultValue={s?.name} className={`${input} mt-1 block w-40`} /></label>
      <label className="text-xs text-zinc-400">Guests<input name="capacity" defaultValue={s?.capacity ?? 6} className={`${input} mt-1 block w-16`} /></label>
      <label className="text-xs text-zinc-400">How many<input name="quantity" defaultValue={s?.quantity ?? 1} className={`${input} mt-1 block w-16`} /></label>
      <label className="text-xs text-zinc-400">Reservation fee $<input name="fee" defaultValue={s ? s.reservationFeeCents / 100 : ''} className={`${input} mt-1 block w-24`} /></label>
      <label className="text-xs text-zinc-400">Bottle min $<input name="bottleMin" defaultValue={s ? s.bottleMinimumCents / 100 : ''} className={`${input} mt-1 block w-24`} /></label>
      <label className="text-xs text-zinc-400">Admissions incl.<input name="admissions" defaultValue={s?.includedAdmissions ?? 0} className={`${input} mt-1 block w-16`} /></label>
      <label className="text-xs text-zinc-400">Conditions<input name="conditions" defaultValue={s?.conditions ?? ''} className={`${input} mt-1 block w-56`} /></label>
      <label className="text-xs text-zinc-400">Map image (https)<input name="mapUrl" defaultValue={s?.mapUrl ?? ''} className={`${input} mt-1 block w-48`} /></label>
      <label className="text-xs text-zinc-400">Order<input name="sortOrder" defaultValue={s?.sortOrder ?? 0} className={`${input} mt-1 block w-14`} /></label>
      <label className="flex items-center gap-1 text-xs"><input type="checkbox" name="birthdayWaived" defaultChecked={s?.birthdayFeeWaived ?? false} /> Waive fee for birthdays</label>
      <label className="flex items-center gap-1 text-xs"><input type="checkbox" name="active" defaultChecked={s?.active ?? true} /> On sale</label>
      <button className={btn}>{s ? 'Save' : 'Add'}</button>
    </form>
  )
}

function RequestTable({ rows, sectionName, promoterName, date }: {
  rows: Awaited<ReturnType<typeof loadRequests>>
  sectionName: Map<string, Awaited<ReturnType<typeof loadSections>>[number]>
  promoterName: Map<string, string>
  date: (d: Date) => string
}) {
  if (rows.length === 0) return <p className="text-sm text-zinc-500">Nothing yet.</p>
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[820px] text-sm">
        <thead><tr className="text-left text-xs uppercase text-zinc-500"><th className="py-1">Name</th><th>Contact</th><th>Party</th><th>Type</th><th>Promoter</th><th>Sent</th><th>Status</th></tr></thead>
        <tbody>
          {rows.map((r) => {
            const s = r.sectionId ? sectionName.get(r.sectionId) : undefined
            const quote = s ? reservationQuote(s, r.occasion) : null
            return (
              <tr key={r.id} className="border-t border-zinc-800 align-top">
                <td className="py-2">{r.name}{r.occasion && <span className="block text-xs text-zinc-500">{r.occasion}</span>}{r.message && <span className="block max-w-xs text-xs text-zinc-500">{r.message}</span>}</td>
                <td className="text-xs">{r.email}<br />{r.phone}</td>
                <td>{r.partySize}</td>
                <td className="text-xs">{REQUEST_KIND_LABEL[r.kind]}{s && <span className="block text-zinc-400">{s.name} · fee {usd(quote!.reservationFeeCents)}{quote!.feeWaived ? ' (waived)' : ''} · min {usd(quote!.bottleMinimumCents)}</span>}</td>
                <td className="text-xs">{r.promoterId ? promoterName.get(r.promoterId) ?? '—' : '—'}</td>
                <td className="text-xs text-zinc-500">{date(r.createdAt)}</td>
                <td>
                  <form action={updateRequestAction} className="flex gap-1">
                    <input type="hidden" name="id" value={r.id} />
                    <select name="status" defaultValue={r.status} className="rounded border border-zinc-700 bg-zinc-900 px-2 py-1 text-xs">
                      {REQUEST_STATUSES.map((st) => <option key={st} value={st}>{st.replace('_', ' ')}</option>)}
                    </select>
                    <input name="note" defaultValue={r.adminNote ?? ''} placeholder="Note" className="w-24 rounded border border-zinc-700 bg-zinc-900 px-2 py-1 text-xs" />
                    <button className="rounded bg-white px-2 text-xs font-semibold text-black">Save</button>
                  </form>
                </td>
              </tr>
            )
          })}
        </tbody>
      </table>
    </div>
  )
}

async function Inbox({ promoterName }: { promoterName: Map<string, string> }) {
  const [join, contact, birthdays] = await Promise.all([loadRequests({ kind: 'join', limit: 200 }), loadRequests({ kind: 'contact', limit: 200 }), loadRequests({ kind: 'birthday', limit: 200 })])
  const date = (d: Date) => new Intl.DateTimeFormat('en-US', { timeZone: 'America/Chicago', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }).format(d)
  return (
    <>
      <Section title={`Team applications · ${join.length}`}><RequestTable rows={join} sectionName={new Map()} promoterName={promoterName} date={date} /></Section>
      <Section title={`Birthday requests without a night picked · ${birthdays.filter((b) => !b.eventId).length}`}><RequestTable rows={birthdays.filter((b) => !b.eventId)} sectionName={new Map()} promoterName={promoterName} date={date} /></Section>
      <Section title={`Contact messages · ${contact.length}`}><RequestTable rows={contact} sectionName={new Map()} promoterName={promoterName} date={date} /></Section>
    </>
  )
}

async function Promoters({ promoters }: { promoters: Awaited<ReturnType<typeof loadPromoters>> }) {
  const all = await loadRequests({ limit: 5000 })
  const sectionIds = [...new Set(all.map((r) => r.eventId).filter((x): x is string => !!x))]
  const sections = new Map((await loadSections(sectionIds)).map((s) => [s.id, s]))
  return (
    <>
      <Section title="Promoters">
        <p className="mb-3 text-xs text-zinc-500">Commission is on section reservation fees they bring in (confirmed or arrived) plus a flat amount per guestlist guest who actually arrives. It never applies to general ticket sales.</p>
        <div className="overflow-x-auto">
          <table className="mb-4 w-full min-w-[820px] text-sm">
            <thead><tr className="text-left text-xs uppercase text-zinc-500"><th className="py-1">Promoter</th><th>Link</th><th>Guests (arrived)</th><th>Sections</th><th>Section fees</th><th>Owed</th><th /></tr></thead>
            <tbody>
              {promoters.map((p) => {
                const rows = all.filter((r) => r.promoterId === p.id).map((r) => {
                  const s = r.sectionId ? sections.get(r.sectionId) : undefined
                  return { kind: r.kind, status: r.status, partySize: r.partySize, feeCents: s ? reservationQuote(s, r.occasion).reservationFeeCents : 0 }
                })
                const e = promoterEarnings(p, rows)
                return (
                  <tr key={p.id} className="border-t border-zinc-800">
                    <td className="py-2">{p.name}{!p.active && <span className="ml-1 text-xs text-red-400">off</span>}</td>
                    <td className="text-xs text-zinc-400">…/guestlist?p={p.code}</td>
                    <td>{e.guestsSignedUp} ({e.guestsArrived})</td>
                    <td>{e.sectionsBooked}</td>
                    <td>{usd(e.sectionFeesCents)}</td>
                    <td className="font-semibold">{usd(e.totalCents)}</td>
                    <td className="text-right"><details><summary className="cursor-pointer text-xs text-zinc-400">Edit</summary><PromoterForm p={p} /></details></td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
        <details><summary className="cursor-pointer text-sm">Add a promoter</summary><PromoterForm /></details>
        <p className="mt-3 text-xs text-zinc-500">Share links like fiftyhospitality.com/guestlist?p=CODE or /vip?p=CODE. The code sticks for that visit.</p>
      </Section>
    </>
  )
}

function PromoterForm({ p }: { p?: Awaited<ReturnType<typeof loadPromoters>>[number] }) {
  return (
    <form action={savePromoterAction} className="mt-2 flex flex-wrap items-end gap-2 text-left">
      {p && <input type="hidden" name="id" value={p.id} />}
      <label className="text-xs text-zinc-400">Name<input name="name" required defaultValue={p?.name} className={`${input} mt-1 block w-40`} /></label>
      <label className="text-xs text-zinc-400">Link code<input name="code" required defaultValue={p?.code} placeholder="tony" className={`${input} mt-1 block w-28`} /></label>
      <label className="text-xs text-zinc-400">Email<input name="email" defaultValue={p?.email ?? ''} className={`${input} mt-1 block w-44`} /></label>
      <label className="text-xs text-zinc-400">Phone<input name="phone" defaultValue={p?.phone ?? ''} className={`${input} mt-1 block w-32`} /></label>
      <label className="text-xs text-zinc-400">% of section fees<input name="commissionPct" defaultValue={p ? p.sectionCommissionBps / 100 : ''} className={`${input} mt-1 block w-20`} /></label>
      <label className="text-xs text-zinc-400">$ per arrived guest<input name="bounty" defaultValue={p ? p.guestBountyCents / 100 : ''} className={`${input} mt-1 block w-20`} /></label>
      <label className="flex items-center gap-1 text-xs"><input type="checkbox" name="active" defaultChecked={p?.active ?? true} /> Active</label>
      <button className={btn}>{p ? 'Save' : 'Add'}</button>
    </form>
  )
}
