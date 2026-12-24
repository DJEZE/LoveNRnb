import Image from 'next/image'
import Link from 'next/link'
import type { ReactNode } from 'react'
import { Prisma } from '@prisma/client'
import { DoorScanner } from '@/components/scan/DoorScanner'
import { can, type Capability, type Viewer } from '@/lib/fiftyfridays/access'
import {
  attributionAction, blockSectionAction, celebrationAction, checkInAction, commissionAction, financeAction, fridayStatusAction, goLiveAction, guestlistAction, memberAction, memberStatusAction,
  releaseSectionAction, scheduleAction, settingsAction, syncAction,
} from '@/lib/fiftyfridays/actions'
import { FF, OWNER_SECTIONS, type SessionSettings } from '@/lib/fiftyfridays/config'
import { reconcileSession } from '@/lib/fiftyfridays/confirm'
import { doorSession } from '@/lib/fiftyfridays/door'
import { usd } from '@/lib/fiftyfridays/finance'
import { loadBookings, loadCommissions, periodKey, promoterStats, sessionReport, syncOverview, type Booking, type SessionReport } from '@/lib/fiftyfridays/reports'
import { ensureSessions, loadExperience, loadSessions, openDates, sectionStates, type Experience, type SectionStatus, type Session } from '@/lib/fiftyfridays/store'
import { bookingFridays, clockLabel, fridayLabel } from '@/lib/fiftyfridays/time'
import { siteOrigin } from '@/lib/tickets/config'
import { getPrisma } from '@/lib/tickets/db'
import { FloorPlan, PlanKey, type PlanState } from './FloorPlan'

type Ctx = { viewer: Viewer; base: string; tab: string; session: Session; sessions: Session[]; exp: Experience; q: Record<string, string | undefined> }
const TABS: { id: string; label: string; caps: Capability[]; night: boolean }[] = [
  { id: 'overview', label: 'Overview', caps: ['overview'], night: true },
  { id: 'mine', label: 'My bookings', caps: ['own'], night: true },
  { id: 'schedule', label: 'Weekly schedule', caps: ['manage'], night: false },
  { id: 'tickets', label: 'RSVPs and tickets', caps: ['bookings'], night: true },
  { id: 'sections', label: 'Sections and map', caps: ['sections'], night: true },
  { id: 'celebrations', label: 'Celebrations', caps: ['manage'], night: true },
  { id: 'promoters', label: 'Promoters', caps: ['promoters'], night: true },
  { id: 'guestlist', label: 'Guestlists', caps: ['guestlist'], night: true },
  { id: 'checkin', label: 'Check-in', caps: ['door'], night: true },
  { id: 'customers', label: 'Customers', caps: ['contacts'], night: false },
  { id: 'finance', label: 'Finance', caps: ['finance'], night: true },
  { id: 'marketing', label: 'Marketing', caps: ['manage'], night: false },
  { id: 'settings', label: 'Settings', caps: ['manage'], night: false },
]
const input = 'min-h-10 w-full rounded-md border border-zinc-700 bg-zinc-950 px-3 py-2 text-sm text-white'
const btn = 'min-h-10 rounded-md bg-white px-4 text-sm font-semibold text-black hover:bg-zinc-200'
const quiet = 'min-h-9 rounded-md border border-zinc-600 px-3 text-sm text-white hover:border-white'
const KIND: Record<string, string> = { ladies_rsvp: 'Ladies RSVP', admission: 'Paid ticket', section: 'Section', celebration: 'Celebration', guestlist: 'Guestlist', comp: 'Complimentary' }
const STATUS: Record<string, string> = { pending_approval: 'Needs approval', confirmed: 'Confirmed', checked_in: 'Checked in', declined: 'Declined', canceled: 'Canceled', refunded: 'Refunded', converted: 'Bought a ticket' }
const SECTION: Record<SectionStatus, { label: string; color: string | null }> = {
  available: { label: 'Available', color: null }, held: { label: 'Held', color: '#FACC15' }, pending_payment: { label: 'Paying now', color: '#FACC15' }, pending_approval: { label: 'Needs approval', color: '#FACC15' },
  reserved: { label: 'Reserved', color: '#FFFFFF' }, complimentary: { label: 'Celebration', color: '#F472B6' }, checked_in: { label: 'Checked in', color: '#22C55E' }, blocked: { label: 'Blocked', color: null },
}

function Panel({ title, children, note }: { title: string; children: ReactNode; note?: ReactNode }) {
  return <section className="mt-8 first:mt-0"><h2 className="text-lg font-semibold text-white">{title}</h2>{note ? <p className="mt-1 max-w-3xl text-sm text-zinc-400">{note}</p> : null}<div className="mt-3">{children}</div></section>
}
function Table({ head, rows, empty }: { head: string[]; rows: ReactNode[][]; empty: string }) {
  if (rows.length === 0) return <p className="text-sm text-zinc-400">{empty}</p>
  return (
    <div className="overflow-x-auto"><table className="w-full min-w-[640px] text-left text-sm">
      <thead><tr className="border-b border-zinc-700 text-zinc-400">{head.map((h, i) => <th key={i} className="py-2 pr-4 font-medium">{h}</th>)}</tr></thead>
      <tbody>{rows.map((r, i) => <tr key={i} className="border-b border-zinc-800 align-top text-zinc-100">{r.map((c, j) => <td key={j} className="py-2.5 pr-4 tabular-nums">{c}</td>)}</tr>)}</tbody>
    </table></div>
  )
}
function Figures({ items }: { items: [string, ReactNode, string?][] }) {
  return <dl className="grid grid-cols-2 gap-x-6 gap-y-5 sm:grid-cols-3 lg:grid-cols-4">{items.map(([k, v, n]) => <div key={k} className="border-t border-zinc-700 pt-2"><dt className="text-sm text-zinc-400">{k}</dt><dd className="mt-0.5 text-2xl font-semibold tabular-nums text-white">{v}</dd>{n ? <p className="text-xs text-zinc-400">{n}</p> : null}</div>)}</dl>
}
function Goal({ label, value, target, show }: { label: string; value: number | null; target: number; show: (n: number) => string }) {
  const pct = value === null || target <= 0 ? 0 : Math.min(100, (value / target) * 100)
  return <div><div className="flex justify-between gap-4 text-sm"><span className="text-zinc-300">{label}</span><span className="tabular-nums text-white">{value === null ? 'Not reported yet' : show(value)} <span className="text-zinc-400">of {show(target)}</span></span></div><div className="mt-1.5 h-2 bg-zinc-800"><div className="h-full bg-white" style={{ width: `${pct}%` }} /></div></div>
}
const Fields = ({ c, extra }: { c: Ctx; extra?: Record<string, string> }) => <>{Object.entries({ base: c.base, tab: c.tab, date: c.session.date, ...extra }).map(([k, v]) => <input key={k} type="hidden" name={k} value={v} />)}</>
const L = ({ t, children }: { t: string; children: ReactNode }) => <label className="block text-sm text-zinc-300"><span className="mb-1 block">{t}</span>{children}</label>
const when = (d: Date) => new Intl.DateTimeFormat('en-US', { timeZone: FF.timeZone, month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }).format(d)

export async function FiftyFridaysPortal({ viewer, base, tab, q }: { viewer: Viewer; base: string; tab: string | undefined; q: Record<string, string | undefined> }) {
  const exp = await loadExperience()
  if (!exp) return <div className="p-6 text-white"><h1 className="text-xl font-bold">FIFTY FRIDAYS</h1><p className="mt-2 text-sm text-amber-200">Run prisma/migrations/20261228000000_fifty_fridays/migration.sql in Neon first.</p></div>
  // Adding new Fridays must never stop the portal from opening: the daily run tries again.
  if (can(viewer, 'manage')) await ensureSessions().catch((error) => console.error(JSON.stringify({ level: 'error', msg: 'fifty_fridays_schedule_failed', error: error instanceof Error ? error.message.slice(0, 300) : 'unknown' })))
  const sessions = await loadSessions()
  const allowed = TABS.filter((t) => t.caps.some((x) => can(viewer, x)))
  const current = allowed.find((t) => t.id === tab) ?? (tab === undefined ? allowed[0] : undefined)
  const tonight = await doorSession()
  const [next] = bookingFridays({ now: new Date(), startDate: exp.startDate, weeks: 1 })
  const doorOnly = viewer.role === 'door'
  const session = doorOnly ? tonight : sessions.find((s) => s.date === q.date) ?? sessions.find((s) => s.date === next) ?? sessions.at(-1)
  if (session && current?.night) await reconcileSession(session.id)
  const c = session ? { viewer, base, tab: current?.id ?? '', session, sessions, exp, q } satisfies Ctx : null
  return (
    <div className="mx-auto max-w-6xl px-4 py-6 font-body text-white">
      <header className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-4"><Image src={FF.logo} alt="5IFTY FRIDAYS" width={1130} height={685} className="h-16 w-auto mix-blend-lighten" /><div><p className="text-sm text-zinc-300">Nightlife management</p><p className="text-sm text-zinc-400">Fifty Hospitality{base !== '/admin/fiftyfridays' ? `, signed in as ${viewer.name}` : ''}</p></div></div>
        {can(viewer, 'manage') ? <p className="text-sm">{exp.status === 'live' ? <a className="underline" href="/fiftyfridays" target="_blank">Live: open the public page</a> : <span className="bg-amber-300 px-2 py-1 font-semibold text-black">Hidden. Not taking bookings</span>}</p> : null}
      </header>
      <nav aria-label="FIFTY FRIDAYS" className="mt-5 flex flex-wrap gap-x-1 border-b border-zinc-700">
        {allowed.map((t) => <Link key={t.id} href={`${base}/${t.id}${session && !doorOnly ? `?date=${session.date}` : ''}`} aria-current={current?.id === t.id ? 'page' : undefined} className={`-mb-px shrink-0 border-b-2 px-3 py-2.5 text-sm ${current?.id === t.id ? 'border-white font-semibold text-white' : 'border-transparent text-zinc-400 hover:text-white'}`}>{t.label}</Link>)}
      </nav>
      {q.ok ? <p role="status" className="mt-4 border-l-4 border-emerald-400 bg-zinc-900 px-3 py-2 text-sm">{q.ok}</p> : null}
      {q.error ? <p role="alert" className="mt-4 border-l-4 border-red-400 bg-zinc-900 px-3 py-2 text-sm">{q.error}</p> : null}
      <div className="mt-6">
        {!current ? <p className="text-sm text-zinc-300">You do not have access to that page.</p> : !c ? <p className="text-sm text-zinc-300">{doorOnly ? 'There is no FIFTY FRIDAYS tonight. Check-in opens on the night.' : 'No Fridays are scheduled yet.'}</p> : (
          <>
            {current.night && !doorOnly ? <FridayPicker c={c} /> : null}
            {await render(current.id, c)}
          </>
        )}
      </div>
    </div>
  )
}

function FridayPicker({ c }: { c: Ctx }) {
  const s = c.session
  return (
    <div className="mb-7 flex flex-wrap items-end justify-between gap-4">
      <div><h1 className="text-2xl font-bold">{fridayLabel(s.date)}</h1><p className="text-sm text-zinc-400">{clockLabel(s.settings.doors)} to {clockLabel(s.settings.close)}{s.settings.title ? `, ${s.settings.title}` : ''}{s.status !== 'open' ? `. ${s.status === 'closed' ? 'Bookings closed' : 'Canceled'}` : ''}</p></div>
      <form className="flex gap-2"><label className="sr-only" htmlFor="ff-date">Friday</label><select id="ff-date" name="date" defaultValue={s.date} className={`${input} w-auto pr-10`}>{c.sessions.map((x) => <option key={x.id} value={x.date}>{fridayLabel(x.date)}{x.status === 'canceled' ? ' (canceled)' : ''}</option>)}</select><button className={quiet}>Go</button></form>
    </div>
  )
}

function render(tab: string, c: Ctx): ReactNode | Promise<ReactNode> {
  switch (tab) {
    case 'overview': return Overview(c)
    case 'mine': return Mine(c)
    case 'schedule': return Schedule(c)
    case 'tickets': return Tickets(c)
    case 'sections': return Sections(c)
    case 'celebrations': return Celebrations(c)
    case 'promoters': return Promoters(c)
    case 'guestlist': return Guestlist(c)
    case 'checkin': return CheckIn(c)
    case 'customers': return Customers(c)
    case 'finance': return Finance(c)
    case 'marketing': return Marketing(c)
    default: return Settings(c)
  }
}

async function Overview(c: Ctx) {
  const [r, promoters] = await Promise.all([sessionReport(c.session), promoterStats(c.session.id)])
  const t = c.session.settings.targets
  const f = r.finance
  return (
    <>
      <Panel title="Targets">
        <div className="grid gap-5 md:grid-cols-2">
          <Goal label="Paid section reservations" value={r.paidSections} target={t.paidSections} show={String} />
          <Goal label="Bar sales from sections (reported)" value={f.sectionBottleCents} target={t.sectionBarCents} show={usd} />
          <Goal label="Active promoters" value={promoters.filter((p) => p.active).length} target={t.promoters} show={String} />
          <Goal label="Sections taken" value={r.paidSections + r.celebrationSections} target={r.sections.filter((s) => s.status !== 'blocked').length} show={String} />
        </div>
      </Panel>
      <Panel title="Bookings">
        <Figures items={[
          ['Total RSVPs', r.rsvps], ['Ladies RSVPs', r.ladiesRsvps], ['Paid tickets', r.paidTickets], ['Ticket revenue', usd(r.admissionCents)],
          ['Paid sections', r.paidSections], ['Celebration sections', r.celebrationSections], ['Sections available', r.availableSections], ['Guests booked in sections', r.sectionGuests],
          ['Checked in', r.checkIns, `of ${r.tickets} tickets. A section scans once for the whole party.`], ['RSVPs that showed up', r.rsvpArrivalRate === null ? '—' : `${r.rsvpArrivalRate}%`],
        ]} />
      </Panel>
      {can(c.viewer, 'finance') ? (
        <Panel title="Money" note="Bar sales are what the venue reported, entered on the Finance tab. Nothing here is a projection.">
          <Figures items={[
            ['Section bottle sales', usd(f.sectionBottleCents), f.sectionBottleCents === null ? 'Not reported yet' : undefined], ['General bar sales', usd(f.generalBarCents), f.generalBarCents === null ? 'Not reported yet' : undefined],
            ['Total bar sales', usd(r.pnl.barTotalCents)], ['Bar commission', usd(r.pnl.barCommissionCents), f.barTerms.method === 'unset' ? 'Confirm the contract method in Finance' : undefined],
            ['Expenses', usd(r.pnl.expensesCents)], ['Estimated profit', usd(r.pnl.profitCents), r.pnl.complete ? undefined : 'Before bar commission'],
          ]} />
        </Panel>
      ) : null}
      <Panel title="Promoters this Friday"><PromoterTable c={c} rows={promoters} /></Panel>
    </>
  )
}

const PromoterTable = ({ c, rows }: { c: Ctx; rows: Awaited<ReturnType<typeof promoterStats>> }) => {
  const t = c.session.settings.targets
  return <Table empty="No promoters yet. Add them in Settings." head={['Promoter', 'Paid sections', 'Ladies RSVPs', 'Celebrations', 'Guestlist']} rows={rows.map((p) => [<>{p.name}{p.active ? '' : ' (off)'}<span className="block text-xs text-zinc-400">?ref={p.code}</span></>, `${p.sections} of ${t.promoterSections}`, `${p.rsvps} of ${t.promoterRsvps}`, `${p.celebrations} of ${t.promoterCelebrations}`, p.guestlist])} />
}

async function Mine(c: Ctx) {
  const id = c.viewer.promoterId
  if (!id) return <p className="text-sm text-zinc-300">Your promoter profile is not set up. Ask an admin.</p>
  const [[me], bookings, commissions] = await Promise.all([promoterStats(c.session.id, id), loadBookings(c.session.id, { promoterId: id }), loadCommissions(id)])
  const t = c.session.settings.targets
  const link = me ? `${siteOrigin()}/fiftyfridays?ref=${me.code}` : ''
  return (
    <>
      <Panel title="Your link" note="Anyone who books through this link is credited to you."><p className="select-all break-all bg-zinc-900 p-3 text-sm">{link}</p></Panel>
      {me ? <Panel title="This Friday"><div className="grid gap-5 md:grid-cols-3"><Goal label="Paid sections" value={me.sections} target={t.promoterSections} show={String} /><Goal label="Ladies RSVPs" value={me.rsvps} target={t.promoterRsvps} show={String} /><Goal label="Celebration leads" value={me.celebrations} target={t.promoterCelebrations} show={String} /></div></Panel> : null}
      <Panel title="Your bookings"><Table empty="No bookings for this Friday yet." head={['Guest', 'Booking', 'Party', 'Status']} rows={bookings.map((b) => [b.name, b.section ? `${KIND[b.kind]} ${b.section}` : KIND[b.kind], b.party, STATUS[b.status]])} /></Panel>
      {me ? <Panel title="Your commissions" note="Commission is earned on paid section reservation fees once the night is over. Refunded bookings are reversed."><Figures items={[['Pending', usd(me.pending)], ['Earned', usd(me.earned)], ['Approved', usd(me.approved)], ['Paid', usd(me.paid)]]} /><div className="mt-5"><Table empty="No commissions yet." head={['Friday', 'Section', 'Amount', 'Status']} rows={commissions.map((x) => [fridayLabel(x.date), x.section ?? '', usd(x.amountCents), x.status])} /></div></Panel> : null}
    </>
  )
}

function Schedule(c: Ctx) {
  const { exp } = c
  return (
    <>
      <Panel title={exp.status === 'live' ? 'Live' : 'Hidden'} note={exp.status === 'live' ? 'The public page is up and taking bookings.' : 'The public page says bookings are not open yet. Check hours, prices and policies in Settings before you go live.'}>
        <form action={goLiveAction}><Fields c={c} extra={{ live: exp.status === 'live' ? '0' : '1' }} /><button className={exp.status === 'live' ? quiet : btn}>{exp.status === 'live' ? 'Hide and stop bookings' : 'Go live'}</button></form>
      </Panel>
      <Panel title="Schedule" note="New Fridays are added automatically each day to keep this many weeks open.">
        <form action={scheduleAction} className="grid max-w-2xl items-end gap-3 sm:grid-cols-4"><Fields c={c} />
          <L t="Weeks open"><input name="weeks" inputMode="numeric" defaultValue={exp.bookingWeeks} className={input} /></L><L t="First Friday"><input type="date" name="start" defaultValue={exp.startDate} className={input} /></L>
          <label className="flex min-h-10 items-center gap-2 text-sm"><input type="checkbox" name="paused" defaultChecked={exp.paused} /> Pause new Fridays</label><button className={btn}>Save</button>
        </form>
      </Panel>
      <Panel title="Fridays">
        <Table empty="No Fridays yet." head={['Friday', 'Hours', 'Status', '']} rows={c.sessions.map((s) => [
          <Link key="d" className="underline" href={`${c.base}/overview?date=${s.date}`}>{fridayLabel(s.date)}</Link>, `${clockLabel(s.settings.doors)} to ${clockLabel(s.settings.close)}`, s.status === 'open' ? (s.date > (openDates(exp).at(-1) ?? '') ? 'Opens later' : 'Open') : s.status === 'closed' ? 'Bookings closed' : 'Canceled',
          <div key="a" className="flex flex-wrap items-center gap-2"><Link className={`${quiet} flex items-center`} href={`${c.base}/settings?date=${s.date}&scope=friday`}>Edit</Link>
            <form action={fridayStatusAction}><Fields c={c} extra={{ date: s.date, to: s.status === 'open' ? 'closed' : 'open' }} /><button className={quiet}>{s.status === 'open' ? 'Close bookings' : 'Open bookings'}</button></form>
            {s.status !== 'canceled' ? <details><summary className="cursor-pointer text-sm text-red-300">Cancel</summary><form action={fridayStatusAction} className="mt-2 flex gap-2"><Fields c={c} extra={{ date: s.date, to: 'canceled' }} /><input name="confirm" placeholder="Type CANCEL" aria-label="Type CANCEL to confirm" className={`${input} w-32`} /><button className={quiet}>Cancel this Friday</button></form></details> : null}
          </div>,
        ])} />
      </Panel>
    </>
  )
}

function PromoterFix({ c, b, promoters }: { c: Ctx; b: Booking; promoters: { id: string; name: string }[] }) {
  if (!can(c.viewer, 'manage')) return <>{b.promoter ?? ''}</>
  return <details><summary className="cursor-pointer">{b.promoter ?? 'None'}</summary><form action={attributionAction} className="mt-2 grid w-48 gap-2"><Fields c={c} extra={{ id: b.id }} /><select name="promoterId" defaultValue={b.promoterId ?? ''} aria-label="Promoter" className={input}><option value="">No promoter</option>{promoters.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select><input name="reason" required placeholder="Reason" aria-label="Reason" className={input} /><button className={quiet}>Change credit</button></form></details>
}
const guest = (c: Ctx, b: Booking) => <>{b.name}{can(c.viewer, 'contacts') ? <span className="block text-xs text-zinc-400">{b.email}{b.phone ? `, ${b.phone}` : ''}</span> : null}{b.notes && can(c.viewer, 'manage') ? <span className="block max-w-xs text-xs text-zinc-400">{b.notes}</span> : null}</>
const exportLink = (c: Ctx, type: string, label = 'Download CSV') => <a className="text-sm underline" href={`/api/fiftyfridays/export?type=${type}&date=${c.session.date}`}>{label}</a>

async function Tickets(c: Ctx) {
  const [rows, promoters] = await Promise.all([loadBookings(c.session.id, { kinds: ['ladies_rsvp', 'admission', 'guestlist', 'comp'] }), promoterStats(null)])
  return <Panel title={`${rows.length} bookings`} note={can(c.viewer, 'contacts') ? exportLink(c, 'bookings') : undefined}><Table empty="No RSVPs or tickets yet." head={['Guest', 'Type', 'Qty', 'Status', 'Promoter', 'Booked']} rows={rows.map((b) => [guest(c, b), KIND[b.kind], b.quantity, STATUS[b.status], <PromoterFix key="p" c={c} b={b} promoters={promoters} />, when(b.createdAt)])} /></Panel>
}

async function Sections(c: Ctx) {
  const [states, rows, promoters] = await Promise.all([sectionStates(c.session.id), loadBookings(c.session.id, { kinds: ['section', 'celebration'] }), promoterStats(null)])
  const manage = can(c.viewer, 'manage')
  const plan: Record<string, PlanState> = Object.fromEntries(states.map((s) => [s.code, { enabled: false, mark: s.status === 'available' ? undefined : s.status === 'blocked' ? 'taken' : 'dim', badge: SECTION[s.status].color ?? undefined, label: `Section ${s.code}: ${OWNER_SECTIONS.includes(s.code) ? "Owner's section" : SECTION[s.status].label}${s.bookingName ? `, ${s.bookingName}` : ''}` }]))
  const free = states.filter((s) => (s.status === 'available' || s.status === 'blocked') && !OWNER_SECTIONS.includes(s.code))
  return (
    <>
      <div className="grid gap-8 lg:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)]">
        <div><FloorPlan states={plan} /><div className="mt-4"><PlanKey /></div><ul className="mt-3 flex flex-wrap gap-x-5 gap-y-1 text-sm text-zinc-300">{[['#FFFFFF', 'Reserved'], ['#F472B6', 'Celebration'], ['#FACC15', 'Paying or waiting'], ['#22C55E', 'Checked in']].map(([k, l]) => <li key={l} className="flex items-center gap-2"><span className="h-3 w-3 rounded-full" style={{ background: k }} />{l}</li>)}</ul></div>
        <div>
          <Figures items={[['Available', states.filter((s) => s.status === 'available').length], ['Reserved', states.filter((s) => s.status === 'reserved').length], ['Celebrations', states.filter((s) => s.status === 'complimentary').length], ['Checked in', states.filter((s) => s.status === 'checked_in').length], ['Blocked', states.filter((s) => s.status === 'blocked').length], ['Waiting', states.filter((s) => ['held', 'pending_payment', 'pending_approval'].includes(s.status)).length]]} />
          {manage ? <form action={blockSectionAction} className="mt-8 flex items-end gap-2"><Fields c={c} /><L t="Block or unblock for this Friday"><select name="section" className={input}>{free.map((s) => <option key={s.code} value={s.code}>Section {s.code}{s.status === 'blocked' ? ' (blocked)' : ''}</option>)}</select></L><button className={quiet}>Switch</button></form> : null}
          <p className="mt-4 text-sm text-zinc-400">{OWNER_SECTIONS.join(', ')} is the owner&apos;s section. It never goes on sale.</p>
        </div>
      </div>
      <Panel title="Reservations" note={can(c.viewer, 'contacts') ? exportLink(c, 'sections') : undefined}>
        <Table empty="No sections booked yet." head={['Section', 'Guest', 'Party', 'Occasion', 'Fee', 'Status', 'Promoter', '']} rows={rows.map((b) => [`${b.section} (${b.bottles} bottles)`, guest(c, b), b.party, b.occasion ?? '', b.kind === 'celebration' ? 'Waived' : usd(b.faceCents), STATUS[b.status], <PromoterFix key="p" c={c} b={b} promoters={promoters} />,
          manage && b.status === 'confirmed' ? <details key="r"><summary className="cursor-pointer">Release</summary><form action={releaseSectionAction} className="mt-2"><Fields c={c} extra={{ id: b.id }} /><p className="mb-2 max-w-[12rem] text-xs text-zinc-400">Turns off their QR code and puts the section back on sale. Does not refund.</p><button className={quiet}>Release section {b.section}</button></form></details> : ''])} />
      </Panel>
    </>
  )
}

async function Celebrations(c: Ctx) {
  const rows = await loadBookings(c.session.id, { kinds: ['celebration'] })
  const cel = c.session.settings.celebration
  const waiting = rows.filter((b) => b.status === 'pending_approval')
  return (
    <>
      <Panel title={`Waiting for you: ${waiting.length}`} note="The section is held until you decide. The bottle minimum always applies.">
        <Table empty="Nothing to approve." head={['Guest', 'Section', 'Occasion', 'Party', 'Promoter', '']} rows={waiting.map((b) => [guest(c, b), `${b.section} (${b.bottles} bottles)`, b.occasion, b.party, b.promoter ?? '', <div key="f" className="flex gap-2"><form action={celebrationAction}><Fields c={c} extra={{ id: b.id, decision: 'approve' }} /><button className={btn}>Approve</button></form><form action={celebrationAction}><Fields c={c} extra={{ id: b.id, decision: 'decline' }} /><button className={quiet}>Decline</button></form></div>])} />
      </Panel>
      <Panel title="All celebration sections" note={`${cel.enabled ? 'On' : 'Off'} for this Friday. ${cel.weeklyLimit === null ? 'No limit set' : `Limit ${cel.weeklyLimit}`}. Eligible: ${cel.sections.join(', ')}.`}><Table empty="None yet." head={['Guest', 'Section', 'Occasion', 'Party', 'Status']} rows={rows.map((b) => [guest(c, b), b.section, b.occasion, b.party, STATUS[b.status]])} /></Panel>
    </>
  )
}

async function Promoters(c: Ctx) {
  const rows = await promoterStats(c.session.id)
  const money = can(c.viewer, 'finance')
  const commissions = money ? await loadCommissions() : []
  const step = (p: (typeof rows)[number], from: 'earned' | 'approved', to: string, label: string) => p[from] > 0 ? <form action={commissionAction} className="flex gap-2"><Fields c={c} extra={{ promoterId: p.id, from, to }} />{to === 'paid' ? <input name="reference" required placeholder="Zelle 1/25" aria-label="Payment reference" className={`${input} w-28`} /> : null}<button className={quiet}>{label} {usd(p[from])}</button></form> : null
  return (
    <>
      <Panel title="This Friday"><PromoterTable c={c} rows={rows} /></Panel>
      {money ? <Panel title="Commission balances" note="Promoters keep the section reservation fee on paid sections they bring. Marking paid only records it: no money moves from here."><Table empty="No promoters yet." head={['Promoter', 'Pending', 'Earned', 'Approved', 'Paid', '']} rows={rows.map((p) => [p.name, usd(p.pending), usd(p.earned), usd(p.approved), usd(p.paid), <div key="a" className="flex flex-wrap gap-2">{step(p, 'earned', 'approved', 'Approve')}{step(p, 'approved', 'paid', 'Record payment of')}</div>])} /></Panel> : null}
      {money ? <Panel title="Every commission" note={exportLink(c, 'commissions')}><Table empty="No commissions yet." head={['Friday', 'Promoter', 'Guest', 'Section', 'Amount', 'Status', '']} rows={commissions.slice(0, 200).map((x) => [x.date, x.promoter, x.guest, x.section, usd(x.amountCents), `${x.status}${x.reference ? ` (${x.reference})` : ''}`, x.status === 'reversed' ? '' : <form key="r" action={commissionAction}><Fields c={c} extra={{ id: x.id, from: x.status, to: 'reversed' }} /><button className="text-sm underline">Reverse</button></form>])} /></Panel> : null}
    </>
  )
}

async function Guestlist(c: Ctx) {
  const own = c.viewer.role === 'promoter'
  const [rows, promoters] = await Promise.all([loadBookings(c.session.id, { kinds: ['guestlist', 'comp'], ...(own ? { promoterId: c.viewer.promoterId ?? '' } : {}) }), own ? [] : promoterStats(null)])
  const until = c.session.settings.admissions.find((a) => a.key === 'guestlist')?.validUntil
  return (
    <>
      <Panel title="Add a guest" note={`They get a QR code by email${until ? `, valid until ${clockLabel(until)}` : ''}. No commission is paid on guestlist entry.`}>
        <form action={guestlistAction} className="grid max-w-3xl items-end gap-3 sm:grid-cols-2 lg:grid-cols-3"><Fields c={c} />
          <L t="Name"><input name="name" required maxLength={120} className={input} /></L><L t="Email"><input name="email" type="email" required className={input} /></L><L t="Phone (optional)"><input name="phone" type="tel" className={input} /></L>
          {own ? null : <L t="Promoter"><select name="promoterId" className={input}><option value="">None</option>{promoters.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select></L>}
          {can(c.viewer, 'manage') ? <L t="Type"><select name="kind" className={input}><option value="guestlist">Guestlist</option><option value="comp">Complimentary (all night)</option></select></L> : null}
          <button className={btn}>Add guest</button>
        </form>
      </Panel>
      <Panel title={`${rows.length} on the list`}><Table empty="Nobody yet." head={['Guest', 'Type', 'Promoter', 'Status']} rows={rows.map((b) => [guest(c, b), KIND[b.kind], b.promoter ?? '', STATUS[b.status]])} /></Panel>
    </>
  )
}

async function CheckIn(c: Ctx) {
  const find = (c.q.find ?? '').trim().toLowerCase()
  const rows = (await loadBookings(c.session.id)).filter((b) => ['confirmed', 'checked_in', 'converted'].includes(b.status) && (!find || b.name.toLowerCase().includes(find) || b.section?.toLowerCase() === find || b.orderNumber?.toLowerCase().includes(find)))
  return (
    <>
      {c.q.scan ? <DoorScanner title="FIFTY FRIDAYS" backHref={`${c.base}/checkin`} endpoint="/api/fiftyfridays/scan" /> : <Link className={`${btn} inline-flex items-center`} href={`${c.base}/checkin?scan=1`}>Scan QR codes</Link>}
      <Panel title="Door list" note="Use this when a phone is dead. The same cutoffs apply as a scan.">
        <form className="mb-4 flex max-w-md gap-2"><input type="hidden" name="date" value={c.session.date} /><input name="find" defaultValue={c.q.find} placeholder="Name, section or order number" aria-label="Find a guest" className={input} /><button className={quiet}>Find</button></form>
        <Table empty="No one matches." head={['Guest', 'Booking', 'Party', '']} rows={rows.slice(0, 200).map((b) => [b.name, b.section ? `Section ${b.section}` : KIND[b.kind], b.party, b.status === 'converted' ? 'Use their paid ticket' : b.status === 'checked_in' && b.quantity === 1 ? 'Checked in' : <form key="f" action={checkInAction}><Fields c={c} extra={{ id: b.id }} /><button className={btn}>{b.status === 'checked_in' ? 'Check in next guest' : 'Check in'}</button></form>])} />
      </Panel>
    </>
  )
}

async function Customers(c: Ctx) {
  const find = (c.q.find ?? '').trim()
  const rows = await getPrisma().$queryRaw<{ email: string; name: string; phone: string | null; bookings: bigint; visits: bigint; last: Date | null; mail: boolean; sms: boolean }[]>(Prisma.sql`
    SELECT b.email, MAX(b.name) AS name, MAX(b.phone) AS phone, COUNT(*) AS bookings, COUNT(DISTINCT s.id) FILTER (WHERE b.status = 'checked_in') AS visits, MAX(s.session_date) FILTER (WHERE b.status = 'checked_in') AS last,
      (ARRAY_AGG(b.email_consent ORDER BY b.created_at DESC))[1] AS mail, (ARRAY_AGG(b.sms_consent ORDER BY b.created_at DESC))[1] AS sms
    FROM experience_bookings b JOIN experience_sessions s ON s.id = b.session_id WHERE b.order_id IS NOT NULL ${find ? Prisma.sql`AND (b.email ILIKE ${`%${find}%`} OR b.name ILIKE ${`%${find}%`})` : Prisma.empty}
    GROUP BY b.email ORDER BY visits DESC, bookings DESC LIMIT 300`)
  return (
    <Panel title="Customers" note={<>The same people as in your main customer list, seen through their FIFTY FRIDAYS bookings. {exportLink(c, 'customers')}</>}>
      <form className="mb-4 flex max-w-md gap-2"><input name="find" defaultValue={find} placeholder="Name or email" aria-label="Find a customer" className={input} /><button className={quiet}>Find</button></form>
      <Table empty="No customers yet." head={['Customer', 'Bookings', 'Visits', 'Last visit', 'Said yes to']} rows={rows.map((r) => [<>{r.name}<span className="block text-xs text-zinc-400">{r.email}{r.phone ? `, ${r.phone}` : ''}</span></>, Number(r.bookings), Number(r.visits), r.last ? fridayLabel(r.last.toISOString().slice(0, 10), 'short') : '', [r.mail && 'email', r.sms && 'texts'].filter(Boolean).join(', ') || 'nothing'])} />
    </Panel>
  )
}

async function Finance(c: Ctx) {
  const r = await sessionReport(c.session)
  const f = r.finance
  const amount = (n: number | null) => (n === null ? '' : (n / 100).toFixed(2))
  const by = (['week', 'month', 'quarter', 'year'] as const).find((x) => x === c.q.by) ?? 'month'
  const past = c.sessions.filter((s) => s.date <= c.session.date && s.status !== 'canceled').slice(-60)
  const reports: [Session, SessionReport][] = []
  for (let i = 0; i < past.length; i += 8) reports.push(...await Promise.all(past.slice(i, i + 8).map(async (s): Promise<[Session, SessionReport]> => [s, s.id === c.session.id ? r : await sessionReport(s)])))
  const groups = new Map<string, { n: number; revenue: number; expenses: number; profit: number; bar: number; missing: number }>()
  for (const [s, x] of reports) {
    const g = groups.get(periodKey(s.date, by)) ?? { n: 0, revenue: 0, expenses: 0, profit: 0, bar: 0, missing: 0 }
    g.n += 1; g.revenue += x.pnl.revenueCents; g.expenses += x.pnl.expensesCents; g.profit += x.pnl.profitCents; g.bar += x.pnl.barTotalCents ?? 0; g.missing += x.pnl.barTotalCents === null ? 1 : 0
    groups.set(periodKey(s.date, by), g)
  }
  const line = (label: string, v: number | null, note?: string, strong = false) => <tr className={`border-b border-zinc-800 ${strong ? 'font-semibold text-white' : 'text-zinc-200'}`}><td className="py-2 pr-4">{label}{note ? <span className="block text-xs font-normal text-zinc-400">{note}</span> : null}</td><td className="py-2 text-right tabular-nums">{usd(v)}</td></tr>
  return (
    <>
      <div className="grid gap-10 lg:grid-cols-2 [&>section]:mt-0">
        <Panel title="Profit and loss" note="Actual sales plus what staff reported. Reservation fees owed to promoters are not counted as revenue.">
          <table className="w-full text-sm"><tbody>
            {line('Paid admission', r.admissionCents)}{line('Ticketing fees kept', r.retainedFeesCents, 'Buyer fees minus card processing')}{line('Section fees kept', r.pnl.retainedSectionCents, `${usd(r.sectionFeesCents)} collected, ${usd(r.owedCents)} owed to promoters`)}
            {line('Bar commission', r.pnl.barCommissionCents, f.barTerms.method === 'unset' ? 'Confirm how the contract calculates it, below' : r.pnl.barTotalCents === null ? 'Waiting for the bar report' : `On ${usd(r.pnl.barTotalCents)} total bar sales`)}
            {line('Sponsorship', f.sponsorshipCents)}{line('Other', f.otherRevenueCents)}{line('Revenue', r.pnl.revenueCents, undefined, true)}
            {f.expenses.map((e) => <tr key={e.label} className="border-b border-zinc-800 text-zinc-200"><td className="py-2 pr-4">{e.label}</td><td className="py-2 text-right tabular-nums">{e.cents ? `-${usd(e.cents)}` : usd(0)}</td></tr>)}
            {line('Estimated profit', r.pnl.profitCents, r.pnl.complete ? undefined : 'Does not include bar commission yet', true)}
          </tbody></table>
        </Panel>
        <Panel title="Report this Friday" note="Leave bar sales blank until the venue reports them.">
          <form action={financeAction} className="grid gap-3"><Fields c={c} />
            <div className="grid grid-cols-2 gap-3"><L t="Section bottle sales $"><input name="sectionBottle" inputMode="decimal" defaultValue={amount(f.sectionBottleCents)} className={input} /></L><L t="General bar sales $"><input name="generalBar" inputMode="decimal" defaultValue={amount(f.generalBarCents)} className={input} /></L><L t="Sponsorship $"><input name="sponsorship" inputMode="decimal" defaultValue={amount(f.sponsorshipCents)} className={input} /></L><L t="Other revenue $"><input name="other" inputMode="decimal" defaultValue={amount(f.otherRevenueCents)} className={input} /></L></div>
            <fieldset><legend className="mb-1 text-sm text-zinc-300">Expenses</legend>{[...f.expenses, { label: '', cents: 0 }, { label: '', cents: 0 }].map((e, i) => <div key={i} className="mb-2 grid grid-cols-[1fr_7rem] gap-2"><input name="expLabel" defaultValue={e.label} placeholder="Add an expense" aria-label="Expense name" className={input} /><input name="expAmount" inputMode="decimal" defaultValue={e.label ? amount(e.cents) : ''} aria-label="Expense amount" className={input} /></div>)}</fieldset>
            <L t="How bar commission works"><select name="method" defaultValue={f.barTerms.method} className={input}><option value="unset">Not confirmed yet (no commission shown)</option><option value="full">Rate applies to the full bar total</option><option value="incremental">Each rate applies only to sales above its level</option></select></L>
            <div className="grid grid-cols-2 gap-3"><L t="Levels (sales = percent)"><textarea name="tiers" rows={5} defaultValue={f.barTerms.tiers.map((t) => `${t.fromCents / 100} = ${t.bps / 100}`).join('\n')} className={input} /></L><L t="Highest rate % (optional)"><input name="maxPct" inputMode="decimal" defaultValue={f.barTerms.maxBps === null ? '' : f.barTerms.maxBps / 100} className={input} /></L></div>
            <button className={btn}>Save report</button>
          </form>
        </Panel>
      </div>
      <Panel title="Over time" note={<>{(['week', 'month', 'quarter', 'year'] as const).map((x) => <Link key={x} className={`mr-4 capitalize ${by === x ? 'font-semibold text-white' : 'underline'}`} href={`${c.base}/finance?date=${c.session.date}&by=${x}`}>{x}</Link>)}{exportLink(c, 'finance')}</>}>
        <Table empty="Nothing yet." head={['Period', 'Fridays', 'Bar sales', 'Revenue', 'Expenses', 'Profit', '']} rows={[...groups].reverse().map(([k, g]) => [by === 'week' ? fridayLabel(k) : k, g.n, usd(g.bar), usd(g.revenue), usd(g.expenses), usd(g.profit), g.missing ? `${g.missing} without a bar report` : ''])} />
      </Panel>
    </>
  )
}

async function Marketing(c: Ctx) {
  const { counts, recent } = await syncOverview()
  const name = (p: string) => (p === 'brevo' ? 'Brevo' : 'Laylo')
  const label: Record<string, string> = { pending: 'Waiting', running: 'Sending', done: 'Synced', failed: 'Failed', skipped: 'Skipped' }
  return (
    <>
      <Panel title="Brevo and Laylo" note="Only people who said yes are sent. A sync problem never affects a booking. Skipped means no consent, or they unsubscribed before.">
        <Table empty="Nothing has been queued yet." head={['Service', 'Status', 'People']} rows={counts.map((x) => [name(x.provider), label[x.status], x.n])} />
        <form action={syncAction} className="mt-4"><Fields c={c} /><button className={quiet}>Retry everything waiting or failed</button></form>
      </Panel>
      <Panel title="Setup"><ul className="list-disc space-y-1 pl-5 text-sm text-zinc-300">
        {[['BREVO_API_KEY', 'Brevo connection'], ['BREVO_LIST_ID_FIFTYFRIDAYS', 'Brevo list just for FIFTY FRIDAYS (optional)'], ['LAYLO_API_TOKEN', 'Laylo connection'], ['LAYLO_DROP_ID_FIFTYFRIDAYS', 'Laylo drop just for FIFTY FRIDAYS (optional)'], ['CRON_SECRET', 'Daily schedule and sync']].map(([k, l]) => <li key={k}>{l}: {process.env[k] ? 'set' : <span className="text-amber-200">not set ({k})</span>}</li>)}
      </ul></Panel>
      <Panel title="Recent"><Table empty="Nothing yet." head={['Person', 'Service', 'Status', 'Tries', 'Note', 'Updated']} rows={recent.map((r) => [r.email, name(r.provider), label[r.status], r.attempts, r.note ?? '', when(r.updatedAt)])} /></Panel>
    </>
  )
}

function SettingsForm({ c, s, scope }: { c: Ctx; s: SessionSettings; scope: 'template' | 'friday' }) {
  const cel = s.celebration
  return (
    <form action={settingsAction} className="grid gap-6"><Fields c={c} extra={{ scope }} />
      <div className="grid gap-3 sm:grid-cols-4"><L t="Doors"><input type="time" name="doors" defaultValue={s.doors} className={input} /></L><L t="Close"><input type="time" name="close" defaultValue={s.close} className={input} /></L><L t="Section fee $"><input name="sectionFee" inputMode="decimal" defaultValue={(s.sectionFeeCents / 100).toFixed(2)} className={input} /></L><L t="Guests per section"><input name="sectionGuests" inputMode="numeric" defaultValue={s.sectionGuests} className={input} /></L>
        <L t="Night title (holiday, guest)"><input name="title" defaultValue={s.title} className={input} /></L><L t="Special guests"><input name="guests" defaultValue={s.guests} className={input} /></L><L t="Flyer image link"><input name="flyerUrl" defaultValue={s.flyerUrl ?? ''} className={input} /></L><L t="Bottle menu link"><input name="bottleMenuUrl" defaultValue={s.bottleMenuUrl ?? ''} className={input} /></L></div>
      <L t="Blocked sections (like 1, 2, S3)"><input name="blocked" defaultValue={s.blockedSections.join(', ')} className={input} /></L>
      <fieldset><legend className="text-sm font-semibold">Tickets</legend><p className="mb-2 text-sm text-zinc-400">A paid ticket with no price is not on sale. The usual buyer fees are added on top.</p>
        <div className="overflow-x-auto"><table className="w-full min-w-[720px] text-sm"><thead><tr className="text-left text-zinc-400"><th className="pb-1 font-medium">Ticket</th><th className="pb-1 font-medium">Price $</th><th className="pb-1 font-medium">Limit</th><th className="pb-1 font-medium">Valid until</th><th className="pb-1 font-medium">Who can use it</th></tr></thead><tbody>
          {s.admissions.map((a) => <tr key={a.key}><td className="py-1 pr-3">{a.name}</td><td className="w-28 pr-2">{a.priceCents === 0 ? 'Free' : <input name={`price_${a.key}`} aria-label={`${a.name} price`} inputMode="decimal" defaultValue={a.priceCents ? (a.priceCents / 100).toFixed(2) : ''} placeholder="Not set" className={input} />}</td><td className="w-24 pr-2"><input name={`cap_${a.key}`} aria-label={`${a.name} limit`} inputMode="numeric" defaultValue={a.cap} className={input} /></td><td className="w-36 pr-2"><input type="time" name={`until_${a.key}`} aria-label={`${a.name} valid until`} defaultValue={a.validUntil ?? ''} className={input} /></td><td><input name={`rule_${a.key}`} aria-label={`${a.name} rule`} defaultValue={a.eligibility} className={input} /></td></tr>)}
        </tbody></table></div></fieldset>
      <fieldset className="grid gap-3 sm:grid-cols-4"><legend className="mb-2 text-sm font-semibold">Celebration sections (fee waived, bottle minimum kept)</legend>
        <label className="flex min-h-10 items-center gap-2 text-sm"><input type="checkbox" name="celEnabled" defaultChecked={cel.enabled} /> Offer them</label><label className="flex min-h-10 items-center gap-2 text-sm"><input type="checkbox" name="celApproval" defaultChecked={cel.requireApproval} /> I approve each one</label>
        <L t="How many per Friday (blank = no limit)"><input name="celLimit" inputMode="numeric" defaultValue={cel.weeklyLimit ?? ''} className={input} /></L><L t="Smallest party"><input name="celParty" inputMode="numeric" defaultValue={cel.minParty} className={input} /></L>
        <div className="sm:col-span-3"><L t="Sections that qualify"><input name="celSections" defaultValue={cel.sections.join(', ')} className={input} /></L></div><L t="Arrive by"><input type="time" name="celArrive" defaultValue={cel.arriveBy ?? ''} className={input} /></L>
        <div className="sm:col-span-2"><L t="Cancellation policy"><input name="celCancel" defaultValue={cel.cancellation} className={input} /></L></div><div className="sm:col-span-2"><L t="No-show policy"><input name="celNoShow" defaultValue={cel.noShow} className={input} /></L></div></fieldset>
      <fieldset className="grid gap-3 sm:grid-cols-3"><legend className="mb-2 text-sm font-semibold">Weekly targets</legend>{([['paidSections', 'Paid sections'], ['sectionBarCents', 'Section bar sales $'], ['promoters', 'Active promoters'], ['promoterSections', 'Sections per promoter'], ['promoterRsvps', 'Ladies RSVPs per promoter'], ['promoterCelebrations', 'Celebrations per promoter']] as const).map(([k, l]) => <L key={k} t={l}><input name={`t_${k}`} inputMode="decimal" defaultValue={k === 'sectionBarCents' ? s.targets[k] / 100 : s.targets[k]} className={input} /></L>)}</fieldset>
      {scope === 'template' ? <label className="flex items-start gap-2 text-sm"><input type="checkbox" name="applyAll" className="mt-0.5" /><span>Also change the Fridays already on the schedule<span className="block text-zinc-400">Fridays you edited on their own stay as they are. Guests keep what they booked.</span></span></label> : null}
      <div><button className={btn}>{scope === 'template' ? 'Save weekly template' : `Save for ${fridayLabel(c.session.date, 'short')} only`}</button></div>
    </form>
  )
}

async function Settings(c: Ctx) {
  const one = c.q.scope === 'friday'
  const [members, log] = await Promise.all([
    getPrisma().$queryRaw<{ id: string; role: string; email: string; name: string; active: boolean; clerk_user_id: string | null; code: string | null }[]>(Prisma.sql`SELECT m.*, p.code FROM experience_members m LEFT JOIN promoters p ON p.id = m.promoter_id WHERE m.experience_id = ${FF.id} ORDER BY m.active DESC, m.role, m.name`),
    getPrisma().$queryRaw<{ actor: string; action: string; target: string | null; created_at: Date }[]>(Prisma.sql`SELECT actor, action, target, created_at FROM experience_audit_log ORDER BY created_at DESC LIMIT 60`),
  ])
  const roles: Record<string, string> = { admin: 'FIFTY FRIDAYS admin', lead: 'Promo team lead', promoter: 'Promoter', door: 'Door staff', venue: 'Venue manager' }
  if (one) return <Panel title={`Edit ${fridayLabel(c.session.date)}`} note={<>Only this Friday changes. Guests who already booked keep what they booked. <Link className="underline" href={`${c.base}/settings`}>Edit the weekly template instead</Link></>}><SettingsForm c={c} s={c.session.settings} scope="friday" /></Panel>
  return (
    <>
      <Panel title="Weekly template" note="Used for new Fridays as they are added. Tick the box at the bottom to change scheduled Fridays too. To change just one, use Weekly schedule, then Edit."><SettingsForm c={c} s={c.exp.template} scope="template" /></Panel>
      <Panel title="Team" note={`They sign in at ${siteOrigin()}/fiftyfridays/team with this exact email, and see only what their role allows.`}>
        <Table empty="No one yet." head={['Name', 'Role', 'Link code', 'Status', '']} rows={members.map((m) => [<>{m.name}<span className="block text-xs text-zinc-400">{m.email}</span></>, roles[m.role], m.code ?? '', m.active ? (m.clerk_user_id ? 'Active' : 'Invited') : 'Off', <form key="f" action={memberStatusAction}><Fields c={c} extra={{ id: m.id, active: m.active ? '0' : '1' }} /><button className={quiet}>{m.active ? 'Turn off access' : 'Turn on access'}</button></form>])} />
        <form action={memberAction} className="mt-5 grid max-w-4xl items-end gap-3 sm:grid-cols-5"><Fields c={c} /><L t="Name"><input name="name" required className={input} /></L><L t="Email"><input name="email" type="email" required className={input} /></L><L t="Role"><select name="role" defaultValue="promoter" className={input}>{Object.entries(roles).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></L><L t="Link code (promoters)"><input name="code" placeholder="tony" className={input} /></L><button className={btn}>Add and invite</button></form>
      </Panel>
      <Panel title="Activity log"><Table empty="Nothing yet." head={['When', 'Who', 'What', '']} rows={log.map((l) => [when(l.created_at), l.actor, l.action.replace(/_/g, ' '), l.target ?? ''])} /></Panel>
    </>
  )
}
